import React, { useEffect, useMemo, useState } from 'react'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Loader2, RefreshCw, Search, MapPin, Calendar, Ruler, Layers, Home, Building2 } from 'lucide-react'

const ADEMEB_BASE = 'https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines'

function buildQuery(postalCodes: string, buildingType: string) {
  const codes = postalCodes.split(/[ ,;]+/).map(c => c.trim()).filter(Boolean)
  const list = codes.length ? codes : ['42160']
  const type = (buildingType || 'maison').toLowerCase()
  const orClause = list.map(c => `(code_postal_ban:${c} OR code_postal_brut:${c})`).join(' OR ')
  const qs = `type_batiment:${type} AND (${orClause})`
  const params = new URLSearchParams({ size: '500', sort: '-date_etablissement_dpe', qs })
  return `${ADEMEB_BASE}?${params.toString()}`
}

const ALL_LABELS = ['A','B','C','D','E','F','G'] as const

const etiquetteColors: Record<string,string> = {
  A: 'bg-emerald-500',
  B: 'bg-lime-500',
  C: 'bg-yellow-400',
  D: 'bg-amber-500',
  E: 'bg-orange-500',
  F: 'bg-rose-500',
  G: 'bg-red-600',
}

function Etiquette({ label, title }: { label?: string, title: string }) {
  const key = (label || '').toUpperCase()
  const color = etiquetteColors[key] || 'bg-slate-400'
  return (
    <div className="flex items-center gap-2" title={title}>
      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${color}`}>
        {key || '?'}
      </span>
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{title}</span>
    </div>
  )
}

function FieldRow({ icon: Icon, label, children }: { icon: any, label: string, children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="h-4 w-4 mt-0.5 text-muted-foreground" />
      <div className="grid grid-cols-[160px_1fr] w-full gap-2 text-sm">
        <div className="text-muted-foreground">{label}</div>
        <div className="font-medium break-words">{children ?? '—'}</div>
      </div>
    </div>
  )
}

function Segmented({ value, onChange }: { value: string, onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-2xl border bg-white p-1 text-sm shadow-sm">
      <button
        className={`flex items-center gap-1 rounded-xl px-3 py-1.5 ${value === 'maison' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        onClick={() => onChange('maison')}
        type="button"
      >
        <Home className="h-4 w-4" /> Maison
      </button>
      <button
        className={`flex items-center gap-1 rounded-xl px-3 py-1.5 ${value === 'appartement' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        onClick={() => onChange('appartement')}
        type="button"
      >
        <Building2 className="h-4 w-4" /> Appartement
      </button>
    </div>
  )
}

function LabelToggle({ label, active, onClick }: { label: string, active: boolean, onClick: () => void }) {
  const color = etiquetteColors[label] || 'bg-slate-400'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-2.5 py-1 text-xs font-bold text-white shadow-sm transition ${color} ${active ? 'opacity-100' : 'opacity-40 hover:opacity-60'}`}
      title={`Filtrer l'étiquette ${label}`}
    >
      {label}
    </button>
  )
}

function normalize(str = '') {
  return str.toString().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

export default function App() {
  const [postalCodes, setPostalCodes] = useState('42160')
  const [buildingType, setBuildingType] = useState('maison')
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(new Set(ALL_LABELS))
  const [communePrefix, setCommunePrefix] = useState('')
  const [minSurface, setMinSurface] = useState('')
  const [maxSurface, setMaxSurface] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<any[]>([])
  const [lastUrl, setLastUrl] = useState('')

  const url = useMemo(() => buildQuery(postalCodes, buildingType), [postalCodes, buildingType])

  const filteredRows = useMemo(() => {
    const wanted = new Set(Array.from(selectedLabels).map(l => String(l).toUpperCase()))
    const prefix = normalize(communePrefix.trim())
    const min = minSurface === '' ? -Infinity : Number(minSurface)
    const max = maxSurface === '' ? Infinity : Number(maxSurface)

    return rows
      .filter(r => wanted.has((r.etiquette_dpe || '').toUpperCase()))
      .filter(r => {
        if (!prefix) return true
        const commune = normalize(r.nom_commune_ban || r.nom_commune || '')
        return commune.startsWith(prefix)
      })
      .filter(r => {
        const s = Number(r.surface_habitable_logement)
        if (Number.isNaN(s)) return false
        return s >= min && s <= max
      })
  }, [rows, selectedLabels, communePrefix, minSurface, maxSurface])

  function toggleLabel(label: string) {
    setSelectedLabels(prev => {
      const next = new Set(prev)
      if (next.has(label)) next.delete(label); else next.add(label)
      if (next.size === 0) return new Set(ALL_LABELS)
      return next
    })
  }

  async function fetchData(customUrl?: string) {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(customUrl || url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setRows(Array.isArray(data?.results) ? data.results : [])
      setLastUrl(customUrl || url)
    } catch (e: any) {
      setError(`Impossible de récupérer les données (${e.message}).`)
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData(url)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">DPE VISUALISER</h1>
          </div>
          <div className="flex w-full max-w-2xl items-center gap-2">
            <Segmented value={buildingType} onChange={setBuildingType} />
            <div className="flex-1 relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Codes postaux (ex: 42160, 42450, 42000)"
                value={postalCodes}
                onChange={(e) => setPostalCodes(e.target.value)}
                className="pl-8"
              />
            </div>
            <Button onClick={() => fetchData(url)} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Afficher'}
            </Button>
            <Button variant="outline" onClick={() => fetchData(lastUrl || url)} title="Rafraîchir" disabled={loading}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Filtres */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {/* Étiquettes DPE */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground mr-1">Étiquettes DPE :</span>
            {ALL_LABELS.map(L => (
              <LabelToggle key={L} label={L} active={selectedLabels.has(L)} onClick={() => toggleLabel(L)} />
            ))}
            <Button variant="outline" className="ml-2" onClick={() => setSelectedLabels(new Set(ALL_LABELS))}>Tout</Button>
          </div>

          {/* Filtre commune (commence par) */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Commune (commence par) :</span>
            <Input
              placeholder="Ex: su (pour Sury...)"
              value={communePrefix}
              onChange={(e) => setCommunePrefix(e.target.value)}
              className="w-56"
            />
          </div>

          {/* Filtre surface min/max */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Surface (m²) :</span>
            <Input
              type="number" inputMode="numeric" placeholder="Min"
              value={minSurface} onChange={(e) => setMinSurface(e.target.value)} className="w-24"
            />
            <span className="text-slate-400">—</span>
            <Input
              type="number" inputMode="numeric" placeholder="Max"
              value={maxSurface} onChange={(e) => setMaxSurface(e.target.value)} className="w-24"
            />
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
            Aucun résultat.
          </div>
        ) : (
          <ScrollArea className="h-[70vh] rounded-2xl border bg-white p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredRows.map((r: any) => (
                <Card key={r._id} className="overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                  <CardHeader className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Badge className="font-mono text-xs" variant="secondary">{r.numero_dpe || '—'}</Badge>
                      <div className="flex items-center gap-3">
                        <Etiquette label={r.etiquette_dpe} title="Étiquette DPE" />
                        <Etiquette label={r.etiquette_ges} title="Étiquette GES" />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="h-4 w-4" />
                      <span>{r.date_etablissement_dpe ? new Date(r.date_etablissement_dpe).toLocaleDateString() : '—'}</span>
                    </div>
                  </CardHeader>
                  <Separator />
                  <CardContent className="p-4 space-y-3">
                    <FieldRow icon={MapPin} label="Adresse">{r.adresse_ban}</FieldRow>
                    <FieldRow icon={Calendar} label="Année construction">{r.annee_construction}</FieldRow>
                    <FieldRow icon={Layers} label="Période construction">{r.periode_construction}</FieldRow>
                    <FieldRow icon={Layers} label="Nombre de niveau">{r.nombre_niveau_logement}</FieldRow>
                    <FieldRow icon={Ruler} label="Surface habitable">{r.surface_habitable_logement}</FieldRow>
                  </CardContent>
                </Card>
              ))}
            </div>
          </ScrollArea>
        )}

        <footer className="mt-6 text-xs text-muted-foreground">
          Données: ADEME – dpe03existant • Affiche uniquement les champs demandés (hors doublons d'en-tête).
        </footer>
      </div>
    </div>
  )
}
