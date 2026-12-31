'use client';

import { useState } from 'react';
import type { SystemType } from '@/types';
import { SYSTEM_LABELS } from '@/types';
import { campaignsApi } from '@/lib/api';
import { AppBar } from '@/components/AppBar';
import { DungeonPlan } from '@/components/DungeonPlan';
import { Button } from '@/components/ui/Button';
import { generatePlan } from '@/lib/dungeonPlan';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

const SYSTEMS: SystemType[] = ['ORDEM_PARANORMAL', 'DND_5E', 'CUSTOM'];

export default function NewCampaignPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [system, setSystem] = useState<SystemType>('CUSTOM');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const campaign = await campaignsApi.create({
        name,
        description: description || undefined,
        system
      });
      window.location.assign(`/campaigns/${campaign.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <><AppBar /><main className={styles.page}>
      <form onSubmit={handleSubmit}>
        <h1 className={styles.title}>Nova campanha</h1>
        <p className={styles.subtitle}>Defina o essencial. Tudo pode ser ajustado depois.</p>

        {error && <div className={styles.error} role="alert">{error}</div>}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="name">Nome da campanha</label>
          <input
            id="name"
            className={styles.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: O Enigma de Ravenhold"
            required
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="description">Descrição</label>
          <textarea
            id="description"
            className={styles.textarea}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Um breve resumo da campanha..."
          />
        </div>

        <fieldset className={styles.field}>
          <legend className={styles.label}>Sistema</legend>
          <div className={styles.systemGrid}>
            {SYSTEMS.map((option) => (
              <label key={option} className={styles.systemOption}>
                <input type="radio" name="system" value={option} checked={system === option} onChange={() => setSystem(option)} />
                {SYSTEM_LABELS[option]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.actions}>
          <Button type="submit" size="lg" loading={submitting} disabled={!name.trim()}>Criar campanha</Button>
          <Button variant="ghost" size="lg" onClick={() => window.location.assign('/')}>Cancelar</Button>
        </div>
      </form>
      <figure className={styles.preview}>
        <DungeonPlan plan={generatePlan(name.trim() || 'Nova campanha', 3, 2)} id="previa" />
        <figcaption><strong>{name.trim() || 'Sem nome ainda'}</strong>A planta da capa nasce do nome da campanha.</figcaption>
      </figure>
    </main></>
  );
}
