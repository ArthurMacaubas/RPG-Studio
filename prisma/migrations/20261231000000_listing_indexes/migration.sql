-- Somente índices novos: nenhuma tabela, coluna ou dado é alterado.
CREATE INDEX IF NOT EXISTS "CampaignFile_campaignId_isTrashed_isArchived_updatedAt_idx" ON "CampaignFile"("campaignId", "isTrashed", "isArchived", "updatedAt");
CREATE INDEX IF NOT EXISTS "FavoriteEntry_fileId_idx" ON "FavoriteEntry"("fileId");
CREATE INDEX IF NOT EXISTS "FileHistoryEntry_fileId_createdAt_idx" ON "FileHistoryEntry"("fileId", "createdAt");
CREATE INDEX IF NOT EXISTS "FileTag_tagId_idx" ON "FileTag"("tagId");
CREATE INDEX IF NOT EXISTS "SessionFile_fileId_idx" ON "SessionFile"("fileId");
CREATE INDEX IF NOT EXISTS "TimelineEvent_fileId_idx" ON "TimelineEvent"("fileId");
