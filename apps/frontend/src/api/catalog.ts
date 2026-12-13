import { api } from './client';

export interface StudyPath {
  id: string;
  name: string;
}

export const listStudyPaths = () => api<StudyPath[]>('/study-paths');
