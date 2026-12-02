import { axiosInstance } from '@halo-dev/api-client';

const SETTINGS_MIGRATION_ENDPOINT =
  '/apis/console.api.commentnext.xhhao.com/v1alpha1/settings-migration';

export interface PendingLegacySettingGroup {
  legacyGroup: string;
  label: string;
  targetGroup: string;
  targetLabel: string;
}

export interface SettingsMigrationStatus {
  pending: boolean;
  legacyGroups: PendingLegacySettingGroup[];
}

export interface SettingsMigrationResult extends SettingsMigrationStatus {
  migrated: boolean;
  migratedCount: number;
  migratedLabels: string[];
}

export async function getSettingsMigrationStatus(): Promise<SettingsMigrationStatus> {
  const { data } = await axiosInstance.get<SettingsMigrationStatus>(
    SETTINGS_MIGRATION_ENDPOINT
  );
  return data;
}

export async function runSettingsMigration(): Promise<SettingsMigrationResult> {
  const { data } = await axiosInstance.post<SettingsMigrationResult>(
    SETTINGS_MIGRATION_ENDPOINT
  );
  return data;
}
