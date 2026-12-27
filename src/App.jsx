import React, { useEffect, useMemo, useState } from 'react';
import { supabase, uploadStageMedia } from './lib/supabase';

const STAGES = [
  { key: 'desain', label: 'Desain' },
  { key: 'print', label: 'Print' },
  { key: 'press', label: 'Press' },
  { key: 'jahit', label: 'Jahit' },
  { key: 'packing', label: 'Packing' },
];

function defaultStages() {
  return STAGES.map((s) => ({
    key: s.key,
    label: s.label,
    done: false,
    note: '',
    media: [],
  }));
}

export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const trackId = (params.get('track') || '').trim().toUpperCase();

  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('asettuiuxai@gmail.com');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');

  const [settings, setSettings] = useState({
    id: 'default',
    store_name: 'Konveksi Jersey',
    whatsapp_admin: '',
    logo_url: '',
  });

  const [orders, setOrders] = useState([]);
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [searchCode, setSearchCode] = useState(trackId);
  const [loading, setLoading] = useState(false);

  const [newOrder, setNewOrder] = useState({
    id: '',
    customer_name: '',
    customer_phone: '',
    product_title: '',
    quantity: 12,
    estimated_finish: '',
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => setSession(s || null));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadSettings() {
    const { data } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();
    if (data) setSettings((prev) => ({ ...prev, ...data }));
  }

  async function loadOrders() {
    const { data } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    setOrders(data || []);
  }

  async function loadTrackedOrder(code) {
    if (!code) {
      setTrackedOrder(null);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('orders')
      .select('*')
      .eq('id', code.toUpperCase())
      .maybeSingle();
    setTrackedOrder(data || null);
    setLoading(false);
  }

  useEffect(() => {
    loadSettings();
    if (trackId) loadTrackedOrder(trackId);
  }, [trackId]);

  useEffect(() => {
    if (session) loadOrders();
  }, [session]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthMsg('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthMsg(error.message);
  }

  async function handleCreateOrder(e) {
    e.preventDefault();
    const code = (newOrder.id || `JRS-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
    const payload = {
      id: code,
      customer_name: newOrder.customer_name.trim(),
      customer_phone: newOrder.customer_phone.trim(),
      product_title: newOrder.product_title.trim(),
      quantity: Number(newOrder.quantity) || 1,
      estimated_finish: newOrder.estimated_finish || null,
      current_stage: 'desain',
      stages: defaultStages(),
    };
    const { error } = await supabase.from('orders').insert(payload);
    if (error) {
      alert(error.message);
      return;
    }
    setNewOrder({
      id: '',
      customer_name: '',
      customer_phone: '',
      product_title: '',
      quantity: 12,
      estimated_finish: '',
    });
    loadOrders();
  }

  async function updateOrderStages(order, nextStages, nextCurrentStage) {
    const { error } = await supabase
      .from('orders')
      .update({
        stages: nextStages,
        current_stage: nextCurrentStage || order.current_stage,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id);
    if (error) {
      alert(error.message);
      return;
    }
    loadOrders();
    if (trackedOrder?.id === order.id) loadTrackedOrder(order.id);
  }

  async function handleUploadMedia(order, stageKey, file) {
    if (!file) return;
    try {
      const uploaded = await uploadStageMedia(order.id, stageKey, file);
      const baseStages = order.stages?.length ? order.stages : defaultStages();
      const nextStages = baseStages.map((st) =>
        st.key === stageKey ? { ...st, media: [...(st.media || []), uploaded] } : st
      );
      await updateOrderStages(order, nextStages, order.current_stage);
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    const { error } = await supabase.from('store_settings').upsert({
      id: 'default',
      store_name: settings.store_name,
      whatsapp_admin: settings.whatsapp_admin,
      logo_url: settings.logo_url,
      updated_at: new Date().toISOString(),
    });
    if (error) alert(error.message);
    else alert('Pengaturan tersimpan.');
  }

  async function handleLogoUpload(file) {
    if (!file) return;
    try {
      const uploaded = await uploadStageMedia('branding', 'logo', file);
      setSettings((prev) => ({ ...prev, logo_url: uploaded.url }));
    } catch (err) {
      alert(err.message);
    }
  }

  const shareUrl = (id) => `${window.location.origin}/?track=${encodeURIComponent(id)}`;

  if (trackId && !session) {
    const stages = trackedOrder?.stages?.length ? trackedOrder.stages : defaultStages();
    return (
      <div style={{ maxWidth: 720, margin: '32px auto', padding: 16, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          {settings.logo_url && <img src={settings.logo_url} alt="Logo" style={{ height: 48 }} />}
          <div>
            <h2 style={{ margin: 0 }}>{settings.store_name}</h2>
            <small>Tracking Pesanan: {trackId}</small>
          </div>
        </div>

        {loading ? (
          <p>Memuat data...</p>
        ) : !trackedOrder ? (
          <p>Pesanan dengan kode <b>{trackId}</b> tidak ditemukan.</p>
        ) : (
          <div>
            <p>
              <b>{trackedOrder.customer_name}</b> — {trackedOrder.product_title} ({trackedOrder.quantity} pcs)
            </p>
            {stages.map((st) => (
              <div key={st.key} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 12, marginBottom: 12 }}>
                <b>{st.label}</b> — {st.done ? 'Selesai' : 'Proses'}
                {st.note && <p style={{ margin: '6px 0' }}>{st.note}</p>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {(st.media || []).map((m, i) =>
                    m.type === 'video' ? (
                      <video key={i} src={m.url} controls style={{ maxWidth: 240, borderRadius: 6 }} />
                    ) : (
                      <img key={i} src={m.url} alt={m.name} style={{ maxWidth: 180, borderRadius: 6 }} />
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 960, margin: '24px auto', padding: 16, fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {settings.logo_url && <img src={settings.logo_url} alt="Logo" style={{ height: 42 }} />}
          <h2 style={{ margin: 0 }}>{settings.store_name}</h2>
        </div>
        {session && (
          <button onClick={() => supabase.auth.signOut()}>Logout</button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = searchCode.trim().toUpperCase();
          window.history.replaceState({}, '', code ? `/?track=${encodeURIComponent(code)}` : '/');
          loadTrackedOrder(code);
        }}
        style={{ marginTop: 16, display: 'flex', gap: 8 }}
      >
        <input
          placeholder="Cek kode tracking (mis. JRS-001)"
          value={searchCode}
          onChange={(e) => setSearchCode(e.target.value)}
          style={{ flex: 1, padding: 8 }}
        />
        <button type="submit">Cek</button>
      </form>

      {trackedOrder && !session && (
        <div style={{ marginTop: 12, padding: 12, border: '1px solid #ddd', borderRadius: 8 }}>
          <b>{trackedOrder.id}</b> — {trackedOrder.customer_name} (Tahap: {trackedOrder.current_stage})
        </div>
      )}

      <hr style={{ margin: '24px 0' }} />

      {!session ? (
        <form onSubmit={handleLogin} style={{ maxWidth: 360, display: 'grid', gap: 10 }}>
          <h3>Login Admin</h3>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
          />
          <button type="submit">Masuk</button>
          {authMsg && <small style={{ color: 'crimson' }}>{authMsg}</small>}
        </form>
      ) : (
        <div style={{ display: 'grid', gap: 24 }}>
          <form onSubmit={handleSaveSettings} style={{ border: '1px solid #ddd', padding: 14, borderRadius: 8, display: 'grid', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Branding Toko</h3>
            <input
              value={settings.store_name}
              onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
              placeholder="Nama Konveksi"
            />
            <input
              value={settings.whatsapp_admin || ''}
              onChange={(e) => setSettings({ ...settings, whatsapp_admin: e.target.value })}
              placeholder="No WA Admin (628...)"
            />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="file" accept="image/*" onChange={(e) => handleLogoUpload(e.target.files?.[0])} />
              {settings.logo_url && <small>Logo siap</small>}
            </div>
            <button type="submit">Simpan Branding</button>
          </form>

          <form onSubmit={handleCreateOrder} style={{ border: '1px solid #ddd', padding: 14, borderRadius: 8, display: 'grid', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Buat Pesanan Baru</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
              <input
                placeholder="Kode (opsional, mis. JRS-001)"
                value={newOrder.id}
                onChange={(e) => setNewOrder({ ...newOrder, id: e.target.value })}
              />
              <input
                placeholder="Nama Pelanggan"
                value={newOrder.customer_name}
                onChange={(e) => setNewOrder({ ...newOrder, customer_name: e.target.value })}
                required
              />
              <input
                placeholder="Item / Jersey"
                value={newOrder.product_title}
                onChange={(e) => setNewOrder({ ...newOrder, product_title: e.target.value })}
                required
              />
              <input
                type="number"
                min={1}
                placeholder="Jumlah"
                value={newOrder.quantity}
                onChange={(e) => setNewOrder({ ...newOrder, quantity: e.target.value })}
              />
              <input
                type="date"
                value={newOrder.estimated_finish}
                onChange={(e) => setNewOrder({ ...newOrder, estimated_finish: e.target.value })}
              />
            </div>
            <button type="submit">Tambah Order</button>
          </form>

          {orders.map((order) => {
            const stages = order.stages?.length ? order.stages : defaultStages();
            return (
              <div key={order.id} style={{ border: '1px solid #ccc', padding: 14, borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <b>{order.id}</b> — {order.customer_name} ({order.product_title}, {order.quantity} pcs)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl(order.id));
                      alert(`Link disalin: ${shareUrl(order.id)}`);
                    }}
                  >
                    Salin Link Pelanggan
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8, marginTop: 12 }}>
                  {stages.map((st) => (
                    <div key={st.key} style={{ border: '1px solid #eee', padding: 8, borderRadius: 6 }}>
                      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="checkbox"
                          checked={!!st.done}
                          onChange={(e) => {
                            const next = stages.map((x) =>
                              x.key === st.key ? { ...x, done: e.target.checked } : x
                            );
                            updateOrderStages(order, next, st.key);
                          }}
                        />
                        <b>{st.label}</b>
                      </label>
                      <input
                        placeholder="Catatan..."
                        value={st.note || ''}
                        onChange={(e) => {
                          const next = stages.map((x) =>
                            x.key === st.key ? { ...x, note: e.target.value } : x
                          );
                          setOrders((prev) =>
                            prev.map((o) => (o.id === order.id ? { ...o, stages: next } : o))
                          );
                        }}
                        onBlur={() => updateOrderStages(order, stages, order.current_stage)}
                        style={{ width: '100%', marginTop: 6, fontSize: 12 }}
                      />
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={(e) => handleUploadMedia(order, st.key, e.target.files?.[0])}
                        style={{ width: '100%', marginTop: 6, fontSize: 11 }}
                      />
                      <small>{(st.media || []).length} file</small>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
