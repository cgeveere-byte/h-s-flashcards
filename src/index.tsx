import React, { useEffect, useState, useRef } from 'react';
import { hostFrameStyle } from './host-style';

const { pluginFetch } = (window as any).__HS_SDK__ || {};
const VERSION = '1.1.11';
const CACHE_PREFIX = 'hs-flashcards:';
const NOTES_PROJECT_KEY = 'hs-flashcards-notes-project-id';
const NOTE_TASK_KEY = 'hs-flashcards-note-task-id';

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

// TickTick escapes markdown punctuation, so "(dog)" comes back as "\(dog\)".
function unescapeTickTick(text) {
  return String(text || '').replace(/\\([^\n\r])/g, '$1');
}

function parseTiming(raw) {
  const m = String(raw || '').match(/(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?/);
  if (!m) return null;
  return { front: Number(m[1]), back: m[2] ? Number(m[2]) : Number(m[1]) };
}

// Note format, one card per Q/A pair. Blank lines are optional.
//   # comments are ignored
//   ## Group name
//   Q: question          (or Q[5/8]: to set front/back seconds)
//   A: answer
//   T: 5/8               optional timing if not set on the Q line
//   xQ: ...              disabled card, skipped
// Extra lines under Q or A are appended, so a side can be more than one line.
export function parseCards(raw, defaults) {
  const frontDefault = Number(defaults?.front) || 5;
  const backDefault = Number(defaults?.back) || 5;
  const lines = unescapeTickTick(raw).replace(/\r/g, '').split('\n');
  const cards = [];
  let group = '';
  let current = null;

  const flush = () => {
    if (!current || current.disabled) {
      current = null;
      return;
    }
    const front = String(current.front || '').trim();
    const back = String(current.back || '').trim();
    if (!front || !back) {
      current = null;
      return;
    }
    cards.push({
      front,
      back,
      frontSeconds: current.frontSeconds || frontDefault,
      backSeconds: current.backSeconds || backDefault,
      group: current.group || '',
    });
    current = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('##')) {
      flush();
      group = trimmed.replace(/^##\s*/, '').trim();
      continue;
    }
    if (trimmed.startsWith('#')) continue;

    const disabled = /^xq\b/i.test(trimmed);
    const q = trimmed.match(/^(?:x)?q(?:\[([^\]]+)\])?\s*:\s*(.*)$/i);
    if (q) {
      flush();
      const timing = parseTiming(q[1]);
      current = {
        front: q[2] || '',
        back: '',
        side: 'front',
        disabled,
        group,
        frontSeconds: timing?.front || 0,
        backSeconds: timing?.back || 0,
      };
      continue;
    }
    const a = trimmed.match(/^a\s*:\s*(.*)$/i);
    if (a && current) {
      current.back = a[1] || '';
      current.side = 'back';
      continue;
    }
    const t = trimmed.match(/^t\s*:\s*(.*)$/i);
    if (t && current) {
      const timing = parseTiming(t[1]);
      if (timing) {
        current.frontSeconds = timing.front;
        current.backSeconds = timing.back;
      }
      continue;
    }
    if (current && current.side === 'back') {
      current.back = `${current.back}\n${line.replace(/^\s+/, '')}`.trim();
    } else if (current) {
      current.front = `${current.front}\n${line.replace(/^\s+/, '')}`.trim();
    }
  }
  flush();
  return cards;
}

async function findNotesProject() {
  try {
    const cached = localStorage.getItem(NOTES_PROJECT_KEY);
    if (cached) return cached;
  } catch {}
  if (!pluginFetch) throw new Error('TickTick token missing');
  const res = await pluginFetch('ticktick', {
    url: 'https://api.ticktick.com/open/v1/project',
    secretInjections: { header: { Authorization: 'Bearer {{api_token}}' } },
  });
  if (!res?.ok) throw new Error('TickTick token missing');
  const projects = await res.json();
  const notes = (Array.isArray(projects) ? projects : []).find((p) => {
    const name = String(p.name || '')
      .trim()
      .toLowerCase()
      .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
      .trim();
    return name === 'notes';
  });
  if (!notes?.id) throw new Error('No Notes list in TickTick');
  try { localStorage.setItem(NOTES_PROJECT_KEY, notes.id); } catch {}
  return notes.id;
}

async function loadNote(title) {
  const projectId = await findNotesProject();
  const res = await pluginFetch('ticktick', {
    url: `https://api.ticktick.com/open/v1/project/${encodeURIComponent(projectId)}/data`,
    secretInjections: { header: { Authorization: 'Bearer {{api_token}}' } },
  });
  if (!res?.ok) throw new Error(`TickTick ${res?.status || 'pull failed'}`);
  const data = await res.json();
  const tasks = data.tasks || data || [];
  const want = String(title || 'Flashcards').trim().toLowerCase();
  const note = (Array.isArray(tasks) ? tasks : []).find(
    (t) => String(t.title || '').trim().toLowerCase() === want
  );
  if (!note) throw new Error(`Create a TickTick note titled "${title || 'Flashcards'}" in Notes`);
  try { localStorage.setItem(NOTE_TASK_KEY, note.id); } catch {}
  return String(note.content || '');
}

function Flashcards({ config = {}, style = {} }) {
  const {
    title = 'Flashcards',
    noteTitle = 'Flashcards',
    groupFilter = '',
    pollSeconds = 60,
    defaultFrontSeconds = 5,
    defaultBackSeconds = 5,
    cardColor = '#fef08a',
    textColor = '#1c1917',
    fontSize = 1.1,
    showUpdated = true,
    labelSize = 11,
  } = config;

  const [sides, setSides] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(null);
  const [lastLoad, setLastLoad] = useState(null);
  const started = useRef(Date.now());
  const cacheKey = `sides:${String(noteTitle || 'Flashcards').trim().toLowerCase()}`;

  const load = async () => {
    try {
      const content = await loadNote(noteTitle);
      const cards = parseCards(content, {
        front: defaultFrontSeconds,
        back: defaultBackSeconds,
      });
      const wanted = String(groupFilter || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const use = wanted.length
        ? cards.filter((c) => wanted.includes(String(c.group || '').toLowerCase()))
        : cards;
      const next = [];
      use.forEach((c, i) => {
        const color = pastelFor(i);
        next.push({
          side: 'front',
          text: c.front,
          seconds: c.frontSeconds,
          group: c.group,
          color,
        });
        next.push({
          side: 'back',
          text: c.back,
          frontLine: String(c.front || '').split('\n').map((s) => s.trim()).find(Boolean) || '',
          seconds: c.backSeconds,
          group: c.group,
          color,
        });
      });
      setSides(next);
      setIndex(0);
      setError(null);
      setLastLoad(new Date());
      writeCache(cacheKey, next);
    } catch (e) {
      setError(String(e.message || e));
      const cached = readCache(cacheKey);
      if (cached && cached.length) setSides(cached);
    }
  };

  useEffect(() => {
    const cached = readCache(cacheKey);
    if (cached && cached.length) setSides(cached);
    load();
    if (!pollSeconds) return;
    const t = setInterval(load, Math.max(15, Number(pollSeconds)) * 1000);
    return () => clearInterval(t);
  }, [noteTitle, groupFilter, pollSeconds, defaultFrontSeconds, defaultBackSeconds]);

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
        <div style={{ opacity: 0.65 }}>No cards in the TickTick note.</div>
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
          {current.side === 'back' && (
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: '-30%',
                overflow: 'hidden',
                pointerEvents: 'none',
                zIndex: 0,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  width: '220%',
                  transform: 'translate(-50%, -50%) rotate(-45deg)',
                  fontFamily: '"Arial Black", "Arial Bold", Impact, sans-serif',
                  fontWeight: 900,
                  WebkitTextStroke: '1.5px currentColor',
                  fontSize: `${2 / Math.max(0.75, contentScale(current.text))}em`,
                  letterSpacing: '0.14em',
                  lineHeight: 1.15,
                  opacity: 0.07,
                  color: 'inherit',
                  textAlign: 'center',
                  whiteSpace: 'nowrap',
                }}
              >
                {Array.from({ length: 14 }, (_, row) => (
                  <div key={row} style={{ transform: `translateX(${row % 2 === 0 ? '0' : '4ch'})` }}>
                    {'ANSWER '.repeat(10)}
                  </div>
                ))}
              </div>
            </div>
          )}
          {current.side === 'back' && (
            <div
              aria-hidden
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: 56,
                height: 56,
                pointerEvents: 'none',
                background: 'linear-gradient(225deg, rgba(0,0,0,0.3) 50%, rgba(255,255,255,0.55) 50%)',
                clipPath: 'polygon(100% 0, 0 0, 100% 100%)',
              }}
            />
          )}
          {current.side === 'back' && current.frontLine && (
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 14,
                right: 64,
                textAlign: 'left',
                fontSize: 18,
                fontWeight: 500,
                lineHeight: 1.2,
                opacity: 0.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                pointerEvents: 'none',
              }}
            >
              {current.frontLine}
            </div>
          )}
          <div style={{ position: 'absolute', top: 8, left: 0, right: 0, fontSize: Number(labelSize) || 11, letterSpacing: 1.5, fontWeight: 700, opacity: 0.55 }}>
            {current.side === 'front' ? 'FRONT' : ''}
          </div>
          <div style={{ position: 'relative', zIndex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{current.text}</div>
          {showUpdated && current.side === 'front' && current.group && (
            <div style={{ position: 'absolute', left: 10, bottom: 28, fontSize: 10, opacity: 0.55 }}>
              {current.group}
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
