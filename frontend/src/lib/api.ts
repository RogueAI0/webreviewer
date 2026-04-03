import axios from 'axios'

export const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }).then((r) => r.data),
  register: (email: string, password: string, full_name: string) =>
    api.post('/auth/register', { email, password, full_name }).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
}

// Dashboard
export const dashboardApi = {
  get: () => api.get('/dashboard').then((r) => r.data),
}

// Keywords
export const keywordsApi = {
  list: (params?: object) => api.get('/keywords', { params }).then((r) => r.data),
  stats: () => api.get('/keywords/stats').then((r) => r.data),
  create: (data: object) => api.post('/keywords', data).then((r) => r.data),
  update: (id: string, data: object) => api.patch(`/keywords/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/keywords/${id}`),
}

// Assets (credentials + domains)
export const assetsApi = {
  list: (params?: object) => api.get('/assets', { params }).then((r) => r.data),
  create: (data: object) => api.post('/assets', data).then((r) => r.data),
  update: (id: string, data: object) => api.patch(`/assets/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/assets/${id}`),
  reveal: (id: string) => api.get(`/assets/${id}/reveal`).then((r) => r.data),
}

// Spider
export const spiderApi = {
  stats:      () => api.get('/spider/stats').then((r) => r.data),
  start:      (data: object) => api.post('/spider/jobs', data).then((r) => r.data),
  bulkCrawl:  () => api.post('/spider/jobs/bulk').then((r) => r.data),
  listJobs:   (params?: object) => api.get('/spider/jobs', { params }).then((r) => r.data),
  getJob:     (id: string) => api.get(`/spider/jobs/${id}`).then((r) => r.data),
  stopJob:    (id: string) => api.post(`/spider/jobs/${id}/stop`).then((r) => r.data),
  deleteJob:  (id: string) => api.delete(`/spider/jobs/${id}`),
  pages:      (id: string, params?: object) => api.get(`/spider/jobs/${id}/pages`, { params }).then((r) => r.data),
}

// TOR
export const torApi = {
  status: () => api.get('/tor/status').then((r) => r.data),
  renew:  () => api.post('/tor/renew').then((r) => r.data),
  stop:   () => api.post('/tor/stop').then((r) => r.data),
  start:  () => api.post('/tor/start').then((r) => r.data),
}

// Findings
export const findingsApi = {
  list: (params?: object) => api.get('/findings', { params }).then((r) => r.data),
  stats: () => api.get('/findings/stats').then((r) => r.data),
  timeline: (params?: object) => api.get('/findings/timeline', { params }).then((r) => r.data),
  updateStatus: (id: string, status: string) =>
    api.patch(`/findings/${id}/status`, { status }).then((r) => r.data),
  updateSentiment: (id: string, sentiment_label: string, sentiment_score?: number) =>
    api.patch(`/findings/${id}/sentiment`, { sentiment_label, sentiment_score }).then((r) => r.data),
  scan: (keyword_ids?: string[]) =>
    api.post('/findings/scan', keyword_ids ? { keyword_ids } : {}).then((r) => r.data),
}
