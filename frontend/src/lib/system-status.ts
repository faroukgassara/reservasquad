import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

export type SystemProblem = 'jobsOff' | 'backupOff' | 'backupLate';

export interface SystemStatus {
    problems: SystemProblem[];
    lastBackupAt: string | null;
}

const api = new Api();

export async function fetchSystemStatus(): Promise<SystemStatus> {
    const res = await api.get('/api/system-status', await CommonFunction.createHeaders({ withToken: true }));
    if (res.status !== HttpStatus.SuccessOK) throw new Error('Could not load the system status');
    return (res.data as { data: SystemStatus }).data;
}
