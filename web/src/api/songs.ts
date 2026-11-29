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
  detail: (id: string) => ['songs', id] as const,
  pitch: (id: string) => ['songs', id, 'pitch'] as const,
}

const isFinished = (status?: SongStatus) => status === 'ready' || status === 'error'

export const useHealth = () =>
  useQuery({
    queryKey: songKeys.health,
    queryFn: () => api.get<Health>('/health').then((res) => res.data),
    staleTime: Infinity,
  })

export const useSongs = () =>
  useQuery({
    queryKey: songKeys.all,
    queryFn: () => api.get<Song[]>('/songs').then((res) => res.data),
  })

export const useSong = (id: string | null) =>
  useQuery({
    queryKey: songKeys.detail(id ?? ''),
    queryFn: () => api.get<Song>(`/songs/${id}`).then((res) => res.data),
    enabled: id !== null,
    refetchInterval: (query) => (isFinished(query.state.data?.status) ? false : 1500),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: songKeys.all }),
  })
}

export const useImportYoutube = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (url: string) => api.post<Song>('/songs/youtube', { url }).then((res) => res.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: songKeys.all }),
  })
}

export const getErrorMessage = (error: unknown) =>
  axios.isAxiosError(error) ? (error.response?.data?.detail ?? error.message) : String(error)

export const audioUrl = (id: string, track: Track, semitones: number) =>
  `/api/songs/${id}/audio?track=${track}&semitones=${semitones}`
