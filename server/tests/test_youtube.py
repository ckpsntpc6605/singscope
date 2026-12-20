import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main  # noqa: E402
import storage  # noqa: E402
from worker import youtube  # noqa: E402

VIDEO_ID = "dQw4w9WgXcQ"


@pytest.mark.parametrize(
    "url",
    [
        f"https://www.youtube.com/watch?v={VIDEO_ID}",
        f"https://www.youtube.com/watch?v={VIDEO_ID}&list=PL123&t=42s",
        f"https://youtu.be/{VIDEO_ID}?si=abc",
        f"https://m.youtube.com/watch?v={VIDEO_ID}",
        f"https://music.youtube.com/watch?v={VIDEO_ID}",
        f"https://www.youtube.com/shorts/{VIDEO_ID}",
        f"youtube.com/watch?v={VIDEO_ID}",
    ],
)
def test_parse_video_id(url):
    assert youtube.parse_video_id(url) == VIDEO_ID


@pytest.mark.parametrize(
    "url",
    ["https://vimeo.com/123", "https://www.youtube.com/watch?v=short", "https://www.youtube.com/@channel", "hello"],
)
def test_parse_video_id_rejects(url):
    with pytest.raises(youtube.YoutubeError):
        youtube.parse_video_id(url)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "SONGS_DIR", tmp_path / "songs")
    monkeypatch.setenv("SINGSCOPE_ENABLE_YOUTUBE", "1")
    monkeypatch.setattr(youtube, "video_title", lambda video_id: ("Test Song", 200.0))

    def fake_fetch(video_id, folder):
        path = folder / "original.webm"
        path.write_bytes(b"audio")
        return path

    def fake_process(folder, original, on_status):
        on_status("separating")
        on_status("analyzing")
        (folder / "pitch.json").write_text('{"hop":0.01,"midi":[null,60]}')

    monkeypatch.setattr(youtube, "fetch_audio", fake_fetch)
    monkeypatch.setattr(main.pipeline, "process", fake_process)
    return TestClient(main.app)


def test_health_reports_youtube_flag(client, monkeypatch):
    assert client.get("/health").json() == {"youtube": True}
    monkeypatch.delenv("SINGSCOPE_ENABLE_YOUTUBE")
    assert client.get("/health").json() == {"youtube": False}


def test_disabled_returns_404(client, monkeypatch):
    monkeypatch.delenv("SINGSCOPE_ENABLE_YOUTUBE")
    assert client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).status_code == 404


def test_invalid_url_returns_400(client):
    response = client.post("/songs/youtube", json={"url": "https://vimeo.com/123"})
    assert response.status_code == 400
    assert "YouTube" in response.json()["detail"]


def test_import_runs_full_pipeline(client):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    song = client.get(f"/songs/{created['id']}").json()
    assert song["status"] == "ready"
    assert song["filename"] == "Test Song"
    assert song["source"] == {"type": "youtube", "videoId": VIDEO_ID}
    assert client.get(f"/songs/{created['id']}/pitch").json()["midi"] == [None, 60]


def test_same_video_is_reused(client):
    first = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    second = client.post("/songs/youtube", json={"url": f"https://www.youtube.com/watch?v={VIDEO_ID}"}).json()
    assert first["id"] == second["id"]
    assert len(client.get("/songs").json()) == 1


def test_too_long_video_returns_400(client, monkeypatch):
    def too_long(video_id):
        raise youtube.YoutubeError("影片長 12.0 分鐘，超過 10 分鐘的上限。")

    monkeypatch.setattr(youtube, "video_title", too_long)
    response = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"})
    assert response.status_code == 400
    assert "10 分鐘" in response.json()["detail"]


def test_download_failure_sets_error(client, monkeypatch):
    def broken(video_id, folder):
        raise RuntimeError("network down")

    monkeypatch.setattr(youtube, "fetch_audio", broken)
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    song = client.get(f"/songs/{created['id']}").json()
    assert song["status"] == "error"
    assert "network down" in song["error"]


def test_rename_song(client):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    renamed = client.patch(f"/songs/{created['id']}", json={"filename": "  我的歌  "})
    assert renamed.status_code == 200
    assert renamed.json()["filename"] == "我的歌"
    assert client.get(f"/songs/{created['id']}").json()["filename"] == "我的歌"
    assert client.get("/songs").json()[0]["filename"] == "我的歌"


@pytest.mark.parametrize("name", ["", "   ", "長" * 201])
def test_rename_rejects_bad_names(client, name):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    assert client.patch(f"/songs/{created['id']}", json={"filename": name}).status_code == 400
    assert client.get(f"/songs/{created['id']}").json()["filename"] == "Test Song"


def test_rename_unknown_song_returns_404(client):
    assert client.patch(f"/songs/{'0' * 32}", json={"filename": "x"}).status_code == 404


def test_reanalyze_redraws_pitch(client, monkeypatch):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    folder = storage.song_dir(created["id"])
    (folder / "vocals.wav").write_bytes(b"vocals")
    monkeypatch.setattr(main.pipeline.pitch, "analyze_file", lambda path: {"hop": 0.01, "midi": [62, 64]})

    response = client.post(f"/songs/{created['id']}/reanalyze")
    assert response.status_code == 202
    assert client.get(f"/songs/{created['id']}").json()["status"] == "ready"
    assert client.get(f"/songs/{created['id']}/pitch").json()["midi"] == [62, 64]


def test_reanalyze_needs_vocals(client):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    assert client.post(f"/songs/{created['id']}/reanalyze").status_code == 409


def test_reanalyze_failure_sets_error(client, monkeypatch):
    created = client.post("/songs/youtube", json={"url": f"https://youtu.be/{VIDEO_ID}"}).json()
    (storage.song_dir(created["id"]) / "vocals.wav").write_bytes(b"vocals")

    def broken(path):
        raise RuntimeError("crepe broke")

    monkeypatch.setattr(main.pipeline.pitch, "analyze_file", broken)
    client.post(f"/songs/{created['id']}/reanalyze")
    song = client.get(f"/songs/{created['id']}").json()
    assert song["status"] == "error"
    assert "crepe broke" in song["error"]
