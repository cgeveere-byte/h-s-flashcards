import React, { useEffect, useState, useRef } from 'react';
import { hostFrameStyle } from './host-style';

const { pluginFetch } = window.__HS_SDK__ || {};
const VERSION = '1.0.13';
const CACHE_PREFIX = 'hs-flashcards:';

function contentScale(text) {
  const n = String(text || '').trim().length;
  if (n <= 8) return 3.2;
  if (n <= 24) return 2.4;
  if (n <= 50) return 1.8;
  if (n <= 100) return 1.25;
  if (n <= 180) return 1;
  return 0.75;
}

function pastelFor(n) {
  const hue = Math.round((Number(n) * 137.508) % 360);
  return `hsl(${hue}, 62%, 80%)`;
}

function formatUpdated(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const mon = d.getMonth() + 1;
  const day = d.getDate();
  return `${hh}:${mm}, ${mon}/${day}`;
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {}
}

const LOCAL_BASE = '/api/plugins/asset/flashcards';

async function loadJson(url, sameOrigin) {
  if (!sameOrigin && pluginFetch) {
    const res = await pluginFetch('flashcards', {
      url,
      method: 'GET',
      cacheTtlMs: 0,
    });
    if (!res.ok) throw new Error(`pluginFetch ${res.status} ${url}`);
    return res.json();
  }
  const res = await fetch(url, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function resolveBase(dataBase) {
  const raw = String(dataBase || '').trim().replace(/\/$/, '');
  if (!raw) return { base: LOCAL_BASE, sameOrigin: true };
  if (raw.startsWith('/')) return { base: raw, sameOrigin: true };
  try {
    const u = new URL(raw, typeof location !== 'undefined' ? location.origin : undefined);
    if (typeof location !== 'undefined' && u.origin === location.origin) {
      return { base: (u.pathname + u.search).replace(/\/$/, ''), sameOrigin: true };
    }
  } catch {}
  return { base: raw, sameOrigin: false };
}

function Flashcards({ config = {}, style = {} }) {
  const {
    title = 'Flashcards',
    groupFilter = '',
    pollSeconds = 30,
    defaultFrontSeconds = 5,
    defaultBackSeconds = 5,
    cardColor = '#fef08a',
    textColor = '#1c1917',
    fontSize = 1.1,
    showUpdated = true,
    labelSize = 11,
    dataBase = '',
  } = config;

  const { base, sameOrigin } = resolveBase(dataBase);
  const groupsUrl = `${base}/groups/index.json`;

  const [sides, setSides] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(null);
  const [lastLoad, setLastLoad] = useState(null);
  const started = useRef(Date.now());

  const load = async () => {
    try {
      const indexJson = await loadJson(groupsUrl, sameOrigin);
      const names = Array.isArray(indexJson.groups) ? indexJson.groups : [];
      const wanted = String(groupFilter || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const use = wanted.length ? names.filter((n) => wanted.includes(n)) : names;
      const next = [];
      for (const name of use) {
        const cardUrl = `${base}/groups/${encodeURIComponent(name)}/cards.json`;
        const data = await loadJson(cardUrl, sameOrigin);
        const cards = Array.isArray(data.cards) ? data.cards : [];
        const imgBase = `${base}/groups/${encodeURIComponent(name)}/`;
        cards.forEach((c) => {
          if (c && c.enabled === false) return;
          const frontSec = Number(c.frontSeconds) || Number(defaultFrontSeconds) || 5;
          const backSec = Number(c.backSeconds) || Number(defaultBackSeconds) || 5;
          const pairColor = pastelFor(next.length / 2);
          next.push({
            side: 'front',
            text: c.front || '',
            image: c.frontImage ? imgBase + c.frontImage : '',
            seconds: frontSec,
            updated: c.updated || '',
            group: name,
            id: c.id,
            color: pairColor,
          });
          next.push({
            side: 'back',
            text: c.back || '',
            image: c.backImage ? imgBase + c.backImage : '',
            seconds: backSec,
            updated: c.updated || '',
            group: name,
            id: c.id,
            color: pairColor,
          });
        });
      }
      setSides(next);
      setError(null);
      setLastLoad(new Date());
      writeCache('sides', next);
    } catch (e) {
      setError(String(e.message || e));
      const cached = readCache('sides');
      if (cached && cached.length) setSides(cached);
    }
  };

  useEffect(() => {
    const cached = readCache('sides');
    if (cached && cached.length) setSides(cached);
    load();
    if (!pollSeconds) return;
    const t = setInterval(load, Math.max(5, Number(pollSeconds)) * 1000);
    return () => clearInterval(t);
  }, [groupsUrl, sameOrigin, groupFilter, pollSeconds]);

  useEffect(() => {
    if (!sides.length) return;
    started.current = Date.now();
  }, [index, sides.length]);

  useEffect(() => {
    if (sides.length <= 1) return;
    const current = sides[index] || sides[0];
    const ms = Math.max(1, Number(current.seconds) || 5) * 1000;
    const timer = setTimeout(() => {
      setIndex((i) => (i + 1) % sides.length);
    }, ms);
    return () => clearTimeout(timer);
  }, [index, sides]);

  const current = sides[index] || sides[0];
  const header = String(title || '').trim();

  return (
    <div
      style={{
        ...hostFrameStyle(style),
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        position: 'relative',
        height: '100%',
      }}
    >
      {header && <div style={{ fontWeight: 600, fontSize: '1.05em', opacity: 0.9 }}>{header}</div>}

      {error && (
        <div style={{ color: '#f87171', fontSize: '0.85em', lineHeight: 1.3 }}>{error}</div>
      )}

      {!current && !error && (
        <div style={{ opacity: 0.65 }}>No cards. Add a group under groups/.</div>
      )}

      {current && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            background: current.color || cardColor || '#fef08a',
            color: textColor || '#1c1917',
            borderRadius: 8,
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            fontSize: `${(Number(fontSize) || 1.1) * contentScale(current.text)}em`,
            fontWeight: 500,
            lineHeight: 1.35,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div style={{ position: 'absolute', top: 8, left: 0, right: 0, fontSize: Number(labelSize) || 11, letterSpacing: 1.5, fontWeight: 700, opacity: 0.55 }}>
            {current.side === 'front' ? 'FRONT' : 'BACK'}
          </div>
          {current.image && (
            <img
              src={current.image}
              alt=""
              style={{ maxWidth: '100%', maxHeight: '45%', objectFit: 'contain', marginBottom: 10, borderRadius: 4 }}
            />
          )}
          <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{current.text}</div>
          {showUpdated && current.side === 'front' && current.updated && (
            <div style={{ position: 'absolute', left: 10, bottom: 28, fontSize: 10, opacity: 0.55 }}>
              {formatUpdated(current.updated)}
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              left: 10,
              right: 10,
              bottom: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: 10,
              opacity: 0.45,
              pointerEvents: 'none',
            }}
          >
            <span>v{VERSION}</span>
            <span>{current.side === 'front' ? 'Q' : 'A'} {Math.floor(index / 2) + 1}/{Math.max(1, Math.ceil(sides.length / 2))}</span>
            {lastLoad && <span>{formatUpdated(lastLoad.toISOString())}</span>}
          </div>
          {sides.length > 1 && (
            <div style={{ position: 'absolute', left: '15%', right: '15%', bottom: 22, height: 3, background: 'rgba(0,0,0,0.15)', borderRadius: 2, overflow: 'hidden' }}>
              <div
                key={index}
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'rgba(0,0,0,0.45)',
                  transformOrigin: 'left center',
                  animation: `flashBar ${Math.max(1, Number(current.seconds) || 5)}s linear forwards`,
                }}
              />
              <style>{`@keyframes flashBar { from { transform: scaleX(1); } to { transform: scaleX(0); } }`}</style>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function FlashcardsPrivacyGate(props: any) {
  const keep = props?.config?.excludeFromPrivacy === true;
  return (
    <div
      data-plugin-version={VERSION}
      style={{ display: 'contents' }}
      {...(keep ? { 'data-hs-privacy-keep': '' } : {})}
    >
      <Flashcards {...props} />
    </div>
  );
}

