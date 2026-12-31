'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { SystemType } from '@/types';
import { SYSTEM_LABELS } from '@/types';
import { campaignsApi } from '@/lib/api';
import { CoverPicker } from '@/components/CoverPicker';
import { COVER_ARTS, coverStyle, cssUrl, isWarm, resolveCover } from '@/lib/cover';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

const SYSTEMS: SystemType[] = ['ORDEM_PARANORMAL', 'DND_5E', 'CUSTOM'];

export default function NewCampaignPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [system, setSystem] = useState<SystemType>('CUSTOM');
  const [coverImage, setCoverImage] = useState<string>(`arte:${COVER_ARTS[0].slug}`);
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
        system,
        coverImage
      });
      window.location.assign(`/campaigns/${campaign.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSubmitting(false);
    }
  }

  const cover = resolveCover(coverImage, '');

  return (
    <main className={`cinema ${styles.page}`} style={coverStyle(cover)} data-warm={isWarm(cover.hues[0])}>
      <div key={cover.source.slice(0, 400)} className={styles.backdrop} style={{ backgroundImage: cssUrl(cover.src) }} aria-hidden="true" />
      <Link href="/" className={styles.back}>Suas campanhas</Link>
      <div className={styles.preview} aria-hidden="true">{name.trim() || 'Sem nome ainda'}</div>
      <form onSubmit={handleSubmit} className={styles.form}>
        <h1>Nova campanha</h1>
        <label>Nome<input value={name} onChange={(event) => setName(event.target.value)} placeholder="O enigma de Ravenhold" required maxLength={120} autoFocus /></label>
        <label>Descrição<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2} placeholder="Uma frase que prenda a mesa. Os jogadores também leem." /></label>
        <fieldset className={styles.systems}>
          <legend>Sistema</legend>
          <div>{SYSTEMS.map((option) => <label key={option}><input type="radio" name="system" value={option} checked={system === option} onChange={() => setSystem(option)} />{SYSTEM_LABELS[option]}</label>)}</div>
        </fieldset>
        <CoverPicker value={coverImage} seed="" onChange={setCoverImage} />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" className="cinema-button" disabled={submitting || !name.trim()}>{submitting ? 'Criando' : 'Criar campanha'}</button>
        <p className={styles.note}>Tudo isto pode mudar depois, nas configurações da campanha.</p>
      </form>
    </main>
  );
}
