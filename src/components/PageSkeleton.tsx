import { Skeleton } from '@/components/ui/Skeleton';

export function PageSkeleton() {
  return <div role="status" aria-label="Carregando" style={{ display: 'grid', gap: 16 }}>
    <Skeleton width="min(60%, 320px)" height={36} />
    <Skeleton height={64} radius="lg" />
    <Skeleton height={280} radius="lg" />
  </div>;
}
