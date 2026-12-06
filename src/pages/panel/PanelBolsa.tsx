import { useEffect, useState, type ChangeEvent } from 'react'
import { Alerta, Button, Card, Field, Input, Select, Spinner, Textarea } from '../../components/ui'
import { pesos } from '../../lib/format'
import { supabase, urlPublica } from '../../lib/supabase'

type Bolsa = { id: string; nombre: string; slug: string; descripcion: string | null; precio_base: number; foto_path: string | null; activo: boolean; orden: number }
type Prod = { id: string; marca_id: string; nombre: string; descripcion: string | null; precio: number | null; foto_path: string | null; agregable_a_bolsa: boolean; activo: boolean; marcas: { nombre: string } | null }
type Base = { bolsa_id: string; producto_id: string; cantidad: number }
type MarcaMin = { id: string; nombre: string; slug: string }

async function subirFoto(bucket: string, carpeta: string, f: File): Promise<string> {
  const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${carpeta}/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, f, { contentType: f.type || undefined })
  if (error) throw new Error('No se pudo subir la foto: ' + error.message)
  return path
}

function Foto({ bucket, path, onSubir, chica }: { bucket: string; path: string | null; onSubir: (f: File) => void; chica?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {path && <img src={urlPublica(bucket, path)} alt="" className={`${chica ? 'size-12' : 'size-20'} rounded-xl bg-white object-cover ring-1 ring-secundario`} />}
      <label className="cursor-pointer rounded-xl bg-secundario/60 px-3 py-2 text-sm font-bold">
        {path ? 'Cambiar foto' : 'Subir foto'}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) onSubir(f) }} />
      </label>
    </div>
  )
}

export default function PanelBolsa() {
  const [bolsas, setBolsas] = useState<Bolsa[] | null>(null)
  const [sel, setSel] = useState('')
  const [prods, setProds] = useState<Prod[]>([])
  const [base, setBase] = useState<Base[]>([])
  const [marcas, setMarcas] = useState<MarcaMin[]>([])
  const [msg, setMsg] = useState<{ tipo: 'exito' | 'error'; t: string } | null>(null)

  const cargar = () => Promise.all([
    supabase.from('bolsas').select('*').order('orden'),
    supabase.from('productos').select('id,marca_id,nombre,descripcion,precio,foto_path,agregable_a_bolsa,activo,marcas(nombre)').order('orden'),
    supabase.from('bolsa_items_base').select('bolsa_id,producto_id,cantidad'),
    supabase.from('marcas').select('id,nombre,slug').neq('estado', 'rechazada').order('nombre'),
  ]).then(([b, p, bi, m]) => {
    const lista = (b.data as Bolsa[]) ?? []
    setBolsas(lista); setSel((s) => s || lista[0]?.id || '')
    setProds((p.data as unknown as Prod[]) ?? []); setBase((bi.data as Base[]) ?? []); setMarcas((m.data as MarcaMin[]) ?? [])
  })
  useEffect(() => { cargar() }, [])

  const aviso = (tipo: 'exito' | 'error', t: string) => { setMsg({ tipo, t }); setTimeout(() => setMsg(null), 3000) }
  const marcaDe = (id: string) => marcas.find((m) => m.id === id)

  if (!bolsas) return <Spinner />
  const bolsa = bolsas.find((b) => b.id === sel)

  async function guardarBolsa(c: Partial<Bolsa>) {
    if (!bolsa) return
    setBolsas((bs) => bs!.map((b) => (b.id === bolsa.id ? { ...b, ...c } : b)))
    const { error } = await supabase.from('bolsas').update(c).eq('id', bolsa.id)
    error ? aviso('error', error.message) : aviso('exito', 'Guardado ✓')
  }
  async function guardarProd(p: Prod, c: Partial<Prod>) {
    setProds((ps) => ps.map((x) => (x.id === p.id ? { ...x, ...c } : x)))
    const { error } = await supabase.from('productos').update(c).eq('id', p.id)
    error ? aviso('error', error.message) : aviso('exito', 'Guardado ✓')
  }
  async function fotoProd(p: Prod, f: File) {
    try { const path = await subirFoto('productos', marcaDe(p.marca_id)?.slug ?? 'bolsa', f); await guardarProd(p, { foto_path: path }) }
    catch (e) { aviso('error', (e as Error).message) }
  }
  async function cantidad(p: Prod, n: number) {
    if (!bolsa) return
    if (n <= 0) { await supabase.from('bolsa_items_base').delete().eq('bolsa_id', bolsa.id).eq('producto_id', p.id) }
    else { await supabase.from('bolsa_items_base').upsert({ bolsa_id: bolsa.id, producto_id: p.id, cantidad: n }) }
    cargar()
  }

  const enBolsa = base.filter((b) => b.bolsa_id === sel)
  const itemsBase = enBolsa.map((b) => ({ b, p: prods.find((p) => p.id === b.producto_id) })).filter((x) => x.p) as { b: Base; p: Prod }[]
  const extras = prods.filter((p) => p.agregable_a_bolsa)

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">🎁 Bolsa</h1>
      {msg && <div className="sticky top-28 z-20"><Alerta tipo={msg.tipo}>{msg.t}</Alerta></div>}
      {bolsas.length > 1 && (
        <Select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Elegir bolsa">{bolsas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}</Select>
      )}

      {bolsa && (
        <Card className="space-y-3" acento="var(--color-amor)">
          <h2 className="text-xl font-bold">La bolsa</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Nombre"><Input defaultValue={bolsa.nombre} key={bolsa.id + 'n'} onBlur={(e) => e.target.value !== bolsa.nombre && guardarBolsa({ nombre: e.target.value })} /></Field>
            <Field label="Precio" hint={pesos(bolsa.precio_base)}><Input type="number" defaultValue={bolsa.precio_base} key={bolsa.id + 'p'} onBlur={(e) => Number(e.target.value) !== bolsa.precio_base && guardarBolsa({ precio_base: Number(e.target.value) || 0 })} /></Field>
            <div className="md:col-span-2"><Field label="Descripción"><Textarea defaultValue={bolsa.descripcion ?? ''} key={bolsa.id + 'd'} onBlur={(e) => e.target.value !== (bolsa.descripcion ?? '') && guardarBolsa({ descripcion: e.target.value || null })} /></Field></div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Foto bucket="festival" path={bolsa.foto_path} onSubir={async (f) => {
              try { await guardarBolsa({ foto_path: await subirFoto('festival', 'bolsas', f) }) } catch (e) { aviso('error', (e as Error).message) }
            }} />
            <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="size-5 accent-bosque" checked={bolsa.activo} onChange={(e) => guardarBolsa({ activo: e.target.checked })} /> Visible en la web</label>
          </div>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">Lo que trae la bolsa</h2>
        {itemsBase.length === 0 && <p className="text-sm">Todavía no tiene productos.</p>}
        {itemsBase.map(({ b, p }) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-fondo p-3">
            <Foto bucket="productos" path={p.foto_path} onSubir={(f) => fotoProd(p, f)} chica />
            <div className="min-w-0 flex-1">
              <Input defaultValue={p.nombre} onBlur={(e) => e.target.value !== p.nombre && guardarProd(p, { nombre: e.target.value })} aria-label="Nombre del producto" />
              <p className="mt-1 text-xs text-bosque/70">{p.marcas?.nombre}</p>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Cantidad">
              <Button variante="borde" className="size-9 !p-0" onClick={() => cantidad(p, b.cantidad - 1)} aria-label="Menos">−</Button>
              <span className="w-6 text-center font-bold">{b.cantidad}</span>
              <Button variante="borde" className="size-9 !p-0" onClick={() => cantidad(p, b.cantidad + 1)} aria-label="Más">+</Button>
            </div>
            <button className="text-sm font-bold text-error underline" onClick={() => cantidad(p, 0)}>Quitar</button>
          </div>
        ))}
        <NuevoProducto marcas={marcas} texto="+ Agregar a la bolsa" conPrecio={false} onCrear={async (marca_id, nombre) => {
          const { data, error } = await supabase.from('productos').insert({ marca_id, nombre, agregable_a_bolsa: false, activo: true }).select('id').single()
          if (error || !data) { aviso('error', error?.message ?? 'Error'); return }
          await supabase.from('bolsa_items_base').insert({ bolsa_id: sel, producto_id: data.id, cantidad: 1 }); cargar()
        }} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">Adicionales</h2>
        <p className="text-sm text-bosque/80">Productos que la gente puede sumar a su bolsa, con precio aparte.</p>
        {extras.map((p) => (
          <div key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl bg-fondo p-3 ${p.activo ? '' : 'opacity-50'}`}>
            <Foto bucket="productos" path={p.foto_path} onSubir={(f) => fotoProd(p, f)} chica />
            <div className="min-w-0 flex-1">
              <Input defaultValue={p.nombre} onBlur={(e) => e.target.value !== p.nombre && guardarProd(p, { nombre: e.target.value })} aria-label="Nombre del adicional" />
              <p className="mt-1 text-xs text-bosque/70">{p.marcas?.nombre}</p>
            </div>
            <Input type="number" className="!w-28" placeholder="Precio" defaultValue={p.precio ?? ''} onBlur={(e) => guardarProd(p, { precio: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Precio" />
            <label className="flex items-center gap-1 text-sm font-bold"><input type="checkbox" className="size-5 accent-bosque" checked={p.activo} onChange={(e) => guardarProd(p, { activo: e.target.checked })} /> Visible</label>
            <button className="text-sm font-bold text-error underline" onClick={() => guardarProd(p, { agregable_a_bolsa: false })}>Quitar</button>
          </div>
        ))}
        <NuevoProducto marcas={marcas} texto="+ Agregar adicional" conPrecio onCrear={async (marca_id, nombre, precio) => {
          const { error } = await supabase.from('productos').insert({ marca_id, nombre, precio: precio ?? null, agregable_a_bolsa: true, activo: true })
          error ? aviso('error', error.message) : cargar()
        }} />
        <p className="text-xs text-bosque/70">Un adicional necesita <strong>precio</strong> para aparecer en la web.</p>
      </Card>
    </div>
  )
}

function NuevoProducto({ marcas, texto, conPrecio, onCrear }: { marcas: MarcaMin[]; texto: string; conPrecio: boolean; onCrear: (marca: string, nombre: string, precio?: number) => Promise<void> }) {
  const [abierto, setAbierto] = useState(false)
  const [marca, setMarca] = useState('')
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  if (!abierto) return <Button variante="suave" onClick={() => setAbierto(true)}>{texto}</Button>
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-secundario/30 p-3">
      <Field label="Marca"><Select value={marca} onChange={(e) => setMarca(e.target.value)}><option value="">Elegí</option>{marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</Select></Field>
      <Field label="Producto"><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></Field>
      {conPrecio && <Field label="Precio"><Input type="number" value={precio} onChange={(e) => setPrecio(e.target.value)} className="!w-28" /></Field>}
      <Button disabled={!marca || !nombre.trim()} onClick={async () => { await onCrear(marca, nombre.trim(), precio ? Number(precio) : undefined); setNombre(''); setPrecio(''); setAbierto(false) }}>Agregar</Button>
      <Button variante="borde" onClick={() => setAbierto(false)}>Cancelar</Button>
    </div>
  )
}
