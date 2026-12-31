/** Porta de entrada da transferência de campanhas: validar, exportar e importar. */
export { CampaignTransferError, remapCustomSystemData, validateCampaignExportDocument } from './campaignTransferValidation';
export { exportCampaign, exportCampaignAsOwner } from './campaignExportService';
export { dryRunCampaignImport, importCampaign } from './campaignImportService';
