import { FileExplorer } from '@/components/FileExplorer';

export default function MapaPage({ params }: { params: { id: string } }) {
  return (
    <FileExplorer
      campaignId={params.id}
      scope="active"
      fixedType="MAP"
      title="Mapas"
    />
  );
}
