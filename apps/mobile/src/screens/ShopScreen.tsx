import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassButton, Panel, Pill, Screen, ui } from '../ui/kit.js';
import { BlockIcon } from '../ui/BlockIcon.js';
import { playUi } from '../platform/uiSound.js';
import { COIN_PACKS, FINISHES, type FinishId } from '../storage/shopStore.js';

export interface ShopScreenProps {
  readonly coins: number;
  readonly owned: readonly string[];
  readonly equipped: string;
  readonly adsRemoved: boolean;
  readonly onBack: () => void;
  /** Called after the player confirms; returns false if the purchase could not be completed. */
  readonly onBuyFinish: (id: FinishId) => Promise<boolean>;
  readonly onEquip: (id: FinishId) => void;
  readonly onBuyPack: (id: string) => Promise<string | null>;
  readonly onRemoveAds: () => Promise<string | null>;
  readonly onRestore: () => Promise<string>;
}

type Modal =
  | { kind: 'confirm-finish'; id: FinishId }
  | { kind: 'insufficient'; id: FinishId }
  | { kind: 'confirm-pack'; id: string }
  | { kind: 'confirm-ads' }
  | null;

const Coin: React.FC<{ readonly size?: number }> = ({ size = 14 }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#f4c462', borderWidth: 1.2, borderColor: '#ffe5a3', alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: size * 0.5, height: size * 0.5, borderRadius: size, borderWidth: 1, borderColor: 'rgba(128,74,10,0.5)' }} />
  </View>
);

export const ShopScreen: React.FC<ShopScreenProps> = (p) => {
  const [tab, setTab] = useState<'finishes' | 'extras'>('finishes');
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const say = (m: string): void => {
    setToast(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  };

  const finishById = (id: string) => FINISHES.find((f) => f.id === id);

  const tapFinish = (id: FinishId): void => {
    const f = finishById(id);
    if (!f) return;
    if (p.equipped === id) {
      playUi('ui_tap_soft');
      say(`${f.name} is already equipped`);
    } else if (p.owned.includes(id)) {
      playUi('equip');
      p.onEquip(id);
      say(`${f.name} equipped`);
    } else if (p.coins >= f.price) {
      playUi('ui_tap_soft');
      setModal({ kind: 'confirm-finish', id });
    } else {
      playUi('soft_warn');
      setModal({ kind: 'insufficient', id });
    }
  };

  const confirm = async (): Promise<void> => {
    const m = modal;
    if (!m) return;
    if (m.kind === 'insufficient') {
      playUi('ui_tap_soft');
      setModal(null);
      setTab('extras');
      return;
    }
    setModal(null);
    if (m.kind === 'confirm-finish') {
      const ok = await p.onBuyFinish(m.id);
      if (ok) {
        playUi('purchase');
        say(`${finishById(m.id)?.name ?? 'Finish'} purchased & equipped`);
      } else say('Purchase could not be completed');
    } else if (m.kind === 'confirm-pack') {
      const msg = await p.onBuyPack(m.id);
      if (msg === null) playUi('purchase');
      say(msg ?? 'Coins added');
    } else {
      const msg = await p.onRemoveAds();
      if (msg === null) playUi('purchase');
      say(msg ?? 'Ads removed forever');
    }
  };

  const modalInfo = ((): { kicker: string; title: string; desc: string; label: string; value: string; cta: string; warn: boolean; finish?: (typeof FINISHES)[number] } | null => {
    if (!modal) return null;
    if (modal.kind === 'confirm-finish') {
      const f = finishById(modal.id)!;
      return { kicker: 'CONFIRM PURCHASE', title: f.name, desc: `Unlock and equip ${f.name} for your rolling block.`, label: 'Total price', value: `${f.price} coins`, cta: 'Confirm', warn: false, finish: f };
    }
    if (modal.kind === 'insufficient') {
      const f = finishById(modal.id)!;
      const short = Math.max(1, f.price - p.coins);
      return { kicker: 'NOT ENOUGH COINS', title: f.name, desc: `You need ${short} more coins to unlock this finish. Grab a coin pack to continue.`, label: 'Short by', value: `${short} coins`, cta: 'Get coins', warn: true, finish: f };
    }
    if (modal.kind === 'confirm-pack') {
      const k = COIN_PACKS.find((x) => x.id === modal.id)!;
      return { kicker: 'CONFIRM PURCHASE', title: `${k.coins.toLocaleString()} Coins`, desc: `${k.tier} coin pack \u2014 added to your balance immediately.`, label: 'Price', value: k.price, cta: 'Confirm', warn: false };
    }
    return { kicker: 'CONFIRM PURCHASE', title: 'Remove Ads Forever', desc: 'One-time purchase. Removes ads permanently and never removes anything else.', label: 'Price', value: '$3.99', cta: 'Confirm', warn: false };
  })();

  return (
    <Screen variant="map">
      <View style={s.top}>
        <Pressable onPress={() => { playUi('ui_tap'); p.onBack(); }} style={s.back} testID="shop-back-button">
          <Text style={s.backGlyph}>{'\u2039'}</Text>
          <Text style={s.backText}>Back</Text>
        </Pressable>
        <Text style={s.title}>Shop</Text>
        <View style={s.tabs}>
          {(['finishes', 'extras'] as const).map((t) => (
            <Pressable
              key={t}
              testID={`shop-tab-${t}`}
              onPress={() => { playUi('ui_tap'); setTab(t); setModal(null); }}
              style={[s.tab, tab === t && s.tabOn]}
            >
              <Text style={[s.tabText, tab === t && { color: '#fff' }]}>{t === 'finishes' ? 'Block Finishes' : 'Coins & Ads'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <GlassButton
          label="Restore"
          testID="shop-restore-button"
          onPress={() => { p.onRestore().then(say).catch(() => undefined); }}
        />
        <Pressable onPress={() => { playUi('ui_tap'); setTab('extras'); }} testID="shop-coin-pill">
          <Pill glyph={'\u25CF'} value={p.coins.toLocaleString()} />
        </Pressable>
      </View>

      {tab === 'finishes' ? (
        <View style={s.grid}>
          {FINISHES.map((f) => {
            const eq = p.equipped === f.id;
            const own = p.owned.includes(f.id);
            const afford = p.coins >= f.price;
            return (
              <Pressable key={f.id} testID={`finish-${f.id}`} onPress={() => tapFinish(f.id)} style={[s.card, eq && s.cardOn]}>
                <BlockIcon colors={f.colors} scale={0.85} />
                <View style={s.meta}>
                  <Text style={s.name} numberOfLines={1}>{f.name}</Text>
                  <Text style={s.note} numberOfLines={1}>{f.desc}</Text>
                  {eq ? (
                    <View style={[s.badge, s.badgeEq]}><Text style={[s.badgeText, { color: '#ff9bbd' }]}>Equipped</Text></View>
                  ) : own ? (
                    <View style={[s.badge, s.badgeOwn]}><Text style={[s.badgeText, { color: ui.ok }]}>Owned {'\u00b7'} Equip</Text></View>
                  ) : (
                    <View style={[s.badge, afford ? s.badgePrice : s.badgeLocked]}>
                      <Coin size={12} />
                      <Text style={[s.badgeText, { color: afford ? '#ffe299' : ui.dim }]}>{f.price}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={s.extras}>
          <Panel style={s.packsPanel}>
            <Text style={s.kicker}>COIN PACKS</Text>
            <View style={s.packs}>
              {COIN_PACKS.map((k) => (
                <Pressable key={k.id} testID={`pack-${k.id}`} onPress={() => { playUi('ui_tap_soft'); setModal({ kind: 'confirm-pack', id: k.id }); }} style={[s.pack, k.best && s.packBest]}>
                  {k.best ? <Text style={s.bestTag}>BEST VALUE</Text> : null}
                  <Text style={s.packLabel}>{k.tier}</Text>
                  <Coin size={26} />
                  <Text style={s.packNum}>{k.coins.toLocaleString()}</Text>
                  <Text style={s.packUnit}>coins</Text>
                  <View style={[s.packPrice, k.best && s.packPriceBest]}><Text style={s.packPriceText}>{k.price}</Text></View>
                </Pressable>
              ))}
            </View>
          </Panel>
          <Panel style={s.adsPanel}>
            <View>
              <Text style={s.kicker}>ONE-TIME UPGRADE</Text>
              <Text style={s.adsTitle}>Remove Ads</Text>
              <Text style={s.adsTag}>One-time purchase {'\u00b7'} Forever</Text>
              <Text style={s.adsDesc}>Removes all ads permanently across every world. Never removes hints, coins, or anything else.</Text>
            </View>
            <Pressable
              testID="shop-remove-ads"
              disabled={p.adsRemoved}
              onPress={() => { playUi('ui_tap_soft'); setModal({ kind: 'confirm-ads' }); }}
              style={[s.adsCta, p.adsRemoved && s.adsCtaOwned]}
            >
              <Text style={[s.adsCtaText, p.adsRemoved && { color: ui.ok }]}>{p.adsRemoved ? 'Ads Removed \u00b7 Owned' : 'Remove Ads \u00b7 $3.99'}</Text>
            </Pressable>
          </Panel>
        </View>
      )}

      {toast ? (
        <Pressable style={s.toast} onPress={() => setToast(null)} testID="shop-toast">
          <View style={s.toastDot} />
          <Text style={s.toastText}>{toast}</Text>
        </Pressable>
      ) : null}

      {modalInfo ? (
        <View style={s.backdrop} testID="shop-modal">
          <View style={s.modal}>
            <View style={s.modalTop}>
              <View style={s.modalVisual}>
                {modalInfo.finish ? <BlockIcon colors={modalInfo.finish.colors} scale={0.7} /> : <Coin size={30} />}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.mKicker, modalInfo.warn && { color: ui.gold }]}>{modalInfo.kicker}</Text>
                <Text style={s.mTitle}>{modalInfo.title}</Text>
                <Text style={s.mDesc}>{modalInfo.desc}</Text>
              </View>
            </View>
            <View style={s.summary}>
              <Text style={s.sumLabel}>{modalInfo.label}</Text>
              <Text style={s.sumVal}>{modalInfo.value}</Text>
            </View>
            <View style={s.mActions}>
              <GlassButton label="Cancel" testID="shop-modal-cancel" onPress={() => setModal(null)} />
              <Pressable testID="shop-modal-confirm" onPress={() => { void confirm(); }} style={s.mConfirm}>
                <Text style={s.mConfirmText}>{modalInfo.cta}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </Screen>
  );
};

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.line },
  backGlyph: { color: ui.dim, fontSize: 24, marginTop: -3 },
  backText: { color: ui.cream, fontSize: 13.5, fontWeight: '600' },
  title: { color: ui.cream, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  tabs: { flexDirection: 'row', backgroundColor: ui.glass, borderRadius: 999, borderWidth: 1, borderColor: ui.line, padding: 2, marginLeft: 8 },
  tab: { minHeight: 38, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  tabOn: { backgroundColor: 'rgba(236,47,107,0.2)', borderColor: 'rgba(236,47,107,0.44)' },
  tabText: { color: ui.dim, fontSize: 13, fontWeight: '600' },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignContent: 'stretch' },
  card: { width: '32%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 18, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.lineSoft },
  cardOn: { borderColor: 'rgba(236,47,107,0.62)', backgroundColor: 'rgba(36,20,38,0.84)' },
  meta: { flex: 1, gap: 5 },
  name: { color: ui.cream, fontSize: 14, fontWeight: '700' },
  note: { color: ui.muted, fontSize: 11 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  badgeEq: { backgroundColor: 'rgba(236,47,107,0.2)', borderColor: 'rgba(236,47,107,0.55)' },
  badgeOwn: { backgroundColor: 'rgba(94,230,184,0.13)', borderColor: 'rgba(94,230,184,0.36)' },
  badgePrice: { backgroundColor: 'rgba(244,196,98,0.12)', borderColor: 'rgba(244,196,98,0.34)' },
  badgeLocked: { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)' },
  extras: { flex: 1, flexDirection: 'row', gap: 14 },
  packsPanel: { flex: 1.38 },
  adsPanel: { flex: 1, justifyContent: 'space-between' },
  kicker: { color: ui.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  packs: { flex: 1, flexDirection: 'row', gap: 10 },
  pack: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: ui.lineSoft },
  packBest: { backgroundColor: 'rgba(244,196,98,0.1)', borderColor: 'rgba(244,196,98,0.48)' },
  bestTag: { position: 'absolute', top: -9, backgroundColor: '#f4b740', color: '#1c1304', fontSize: 10, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  packLabel: { color: ui.muted, fontSize: 11, fontWeight: '600' },
  packNum: { color: ui.cream, fontSize: 20, fontWeight: '800' },
  packUnit: { color: ui.dim, fontSize: 11, marginTop: -4 },
  packPrice: { alignSelf: 'stretch', height: 36, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  packPriceBest: { backgroundColor: '#ec2f6b', borderColor: 'rgba(255,168,198,0.55)' },
  packPriceText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  adsTitle: { color: ui.cream, fontSize: 18, fontWeight: '700' },
  adsTag: { color: ui.dim, fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  adsDesc: { color: ui.dim, fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  adsCta: { height: 44, borderRadius: 999, backgroundColor: '#ec2f6b', borderWidth: 1, borderColor: 'rgba(255,168,198,0.52)', alignItems: 'center', justifyContent: 'center' },
  adsCtaOwned: { backgroundColor: 'rgba(94,230,184,0.14)', borderColor: 'rgba(94,230,184,0.38)' },
  adsCtaText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  toast: { position: 'absolute', top: 6, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(14,21,36,0.96)', borderWidth: 1, borderColor: 'rgba(94,230,184,0.48)' },
  toastDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ui.ok },
  toastText: { color: ui.cream, fontSize: 12.5, fontWeight: '600' },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(6,9,16,0.74)', alignItems: 'center', justifyContent: 'center' },
  modal: { width: 444, maxWidth: '92%', borderRadius: 24, backgroundColor: 'rgba(16,21,38,0.98)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', padding: 20, gap: 14 },
  modalTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  modalVisual: { width: 60, height: 68, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: ui.lineSoft, alignItems: 'center', justifyContent: 'center' },
  mKicker: { color: ui.pink, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  mTitle: { color: ui.cream, fontSize: 19, fontWeight: '700' },
  mDesc: { color: ui.dim, fontSize: 12.5, lineHeight: 18 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: ui.lineSoft },
  sumLabel: { color: ui.dim, fontSize: 13 },
  sumVal: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  mActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  mConfirm: { minHeight: 44, paddingHorizontal: 22, borderRadius: 999, backgroundColor: '#ec2f6b', borderWidth: 1, borderColor: 'rgba(255,168,198,0.56)', alignItems: 'center', justifyContent: 'center' },
  mConfirmText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
});
