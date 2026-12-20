import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PitchCurve } from '@singscope/core'
import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export type SongStatus = 'queued' | 'downloading' | 'converting' | 'separating' | 'analyzing' | 'ready' | 'error'
export type Track = 'mix' | 'instrumental' | 'vocals'

export type Song = {
  id: string
  filename: string
  status: SongStatus
  error: string | null
  createdAt: number
  source?: { type: 'youtube'; videoId: string }
}

export type Health = { youtube: boolean }

const songKeys = {
  health: ['health'] as const,
  all: ['songs'] as const,
  pitch: (id: string) => ['songs', id, 'pitch'] as const,
}

const isFinished = (status?: SongStatus) => status === 'ready' || status === 'error'

export const useHealth = () =>
  useQuery({
    queryKey: songKeys.health,
    queryFn: () => api.get<Health>('/health').then((res) => res.data),
    staleTime: Infinity,
  })

/** All songs, newest first. Polls while any song is still being processed. */
export const useSongs = () =>
  useQuery({
    queryKey: songKeys.all,
    queryFn: () => api.get<Song[]>('/songs').then((res) => res.data),
    refetchInterval: (query) => (query.state.data?.every((song) => isFinished(song.status)) ? false : 1500),
  })

export const useSongPitch = (id: string | null, enabled: boolean) =>
  useQuery({
    queryKey: songKeys.pitch(id ?? ''),
    queryFn: () => api.get<PitchCurve>(`/songs/${id}/pitch`).then((res) => res.data),
    enabled: id !== null && enabled,
    staleTime: Infinity,
  })

export const useUploadSong = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return api.post<Song>('/songs', form).then((res) => res.data)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: songKeys.all, exact: true }),
  })
}

export const useImportYoutube = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (url: string) => api.post<Song>('/songs/youtube', { url }).then((res) => res.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: songKeys.all, exact: true }),
  })
}

export const useRenameSong = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, filename }: { id: string; filename: string }) =>
      api.patch<Song>(`/songs/${id}`, { filename }).then((res) => res.data),
    onSuccess: (song) =>
      queryClient.setQueryData<Song[]>(songKeys.all, (songs) => songs?.map((item) => (item.id === song.id ? song : item))),
  })
}

/** Draw the pitch curve again from the separated vocals. The song is busy until it is ready again. */
export const useReanalyzeSong = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.post<Song>(`/songs/${id}/reanalyze`).then((res) => res.data),
    onSuccess: (song) => {
      // Drop the old curve, so the new one loads once the song is ready.
      queryClient.removeQueries({ queryKey: songKeys.pitch(song.id) })
      queryClient.setQueryData<Song[]>(songKeys.all, (songs) => songs?.map((item) => (item.id === song.id ? song : item)))
      // Start polling the list until the song is ready.
      return queryClient.invalidateQueries({ queryKey: songKeys.all, exact: true })
    },
  })
}

export const getErrorMessage = (error: unknown) =>
  axios.isAxiosError(error) ? (error.response?.data?.detail ?? error.message) : String(error)

export const thumbnailUrl = (song: Song) =>
  song.source?.type === 'youtube' ? `https://i.ytimg.com/vi/${song.source.videoId}/mqdefault.jpg` : null

export const audioUrl = (id: string, track: Track, semitones: number) =>
  `/api/songs/${id}/audio?track=${track}&semitones=${semitones}`
