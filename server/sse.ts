import type { Response } from 'express';
import type { AdminSyncCategory } from '../src/utils/schoolLogic';

const studentStreams = new Map<string, Set<Response>>();

export function addStudentStream(studentId: string, res: Response): () => void {
  let clients = studentStreams.get(studentId);
  if (!clients) {
    clients = new Set();
    studentStreams.set(studentId, clients);
  }
  clients.add(res);

  return () => {
    const set = studentStreams.get(studentId);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) {
      studentStreams.delete(studentId);
    }
  };
}

export type PortalUpdateType =
  | 'grades'
  | 'schedule'
  | 'exams'
  | 'notices'
  | 'files'
  | 'profile'
  | 'messages';

export function notifyStudentUpdate(
  studentId: string,
  event: { type: PortalUpdateType; message: string }
): void {
  const clients = studentStreams.get(studentId);
  if (!clients || clients.size === 0) return;

  const payload = JSON.stringify({
    ...event,
    timestamp: new Date().toISOString(),
  });

  for (const res of clients) {
    try {
      res.write(`event: portal_update\ndata: ${payload}\n\n`);
    } catch {
      clients.delete(res);
    }
  }
}

export function notifyMultipleStudents(
  studentIds: string[],
  event: { type: PortalUpdateType; message: string }
): void {
  const uniqueIds = new Set(studentIds.filter(Boolean));
  for (const id of uniqueIds) {
    notifyStudentUpdate(id, event);
  }
}

interface AdminStreamEntry {
  res: Response;
  schoolId: string;
  adminId: string;
}

const adminStreamsByAdminId = new Map<string, Set<AdminStreamEntry>>();
const adminStreamsBySchoolId = new Map<string, Set<AdminStreamEntry>>();

export function addAdminStream(schoolId: string, adminId: string, res: Response): () => void {
  const entry: AdminStreamEntry = { res, schoolId, adminId };

  let byAdmin = adminStreamsByAdminId.get(adminId);
  if (!byAdmin) {
    byAdmin = new Set();
    adminStreamsByAdminId.set(adminId, byAdmin);
  }
  byAdmin.add(entry);

  let bySchool = adminStreamsBySchoolId.get(schoolId);
  if (!bySchool) {
    bySchool = new Set();
    adminStreamsBySchoolId.set(schoolId, bySchool);
  }
  bySchool.add(entry);

  return () => {
    const aSet = adminStreamsByAdminId.get(adminId);
    if (aSet) {
      aSet.delete(entry);
      if (aSet.size === 0) adminStreamsByAdminId.delete(adminId);
    }
    const sSet = adminStreamsBySchoolId.get(schoolId);
    if (sSet) {
      sSet.delete(entry);
      if (sSet.size === 0) adminStreamsBySchoolId.delete(schoolId);
    }
  };
}

export interface AdminSyncEventPayload {
  category: AdminSyncCategory;
  message: string;
  studentId?: string;
  actorAdminId?: string;
}

function sendAdminEventToSet(set: Set<AdminStreamEntry> | undefined, event: AdminSyncEventPayload): void {
  if (!set || set.size === 0) return;
  const serialized = JSON.stringify({
    ...event,
    timestamp: new Date().toISOString(),
  });
  for (const entry of set) {
    try {
      entry.res.write(`event: admin_update\ndata: ${serialized}\n\n`);
    } catch {
      set.delete(entry);
    }
  }
}

export function notifyAdminAccountUpdate(adminId: string, event: AdminSyncEventPayload): void {
  if (!adminId) return;
  sendAdminEventToSet(adminStreamsByAdminId.get(adminId), event);
}

export function notifySchoolAdmins(schoolId: string, event: AdminSyncEventPayload): void {
  if (!schoolId) return;
  sendAdminEventToSet(adminStreamsBySchoolId.get(schoolId), event);
}

const appReleaseStreams = new Set<Response>();

export function addAppReleaseStream(res: Response): () => void {
  appReleaseStreams.add(res);
  return () => {
    appReleaseStreams.delete(res);
  };
}

export function broadcastAppReleaseUpdate(payload: {
  version: string;
  buildId: string;
  assetsBuildId?: string;
  iconHash?: string;
  versionCode: number;
  releaseTitle: string;
  releaseNotes: string;
  supervisorCredit: string;
  preparerCredit: string;
  updatedAt: string;
}): void {
  if (appReleaseStreams.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const res of appReleaseStreams) {
    try {
      res.write(`event: app_update\ndata: ${serialized}\n\n`);
    } catch {
      appReleaseStreams.delete(res);
    }
  }
}
