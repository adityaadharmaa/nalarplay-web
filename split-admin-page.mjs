import fs from 'node:fs';

const adminPath = 'src/app/admin/page.tsx';
const src = fs.readFileSync(adminPath, 'utf8');
fs.writeFileSync('/tmp/admin-page.backup.tsx', src);

const lines = src.split('\n');
console.log(`Baris awal src/app/admin/page.tsx: ${lines.length} baris`);

// 1. Ambil blok definisi tipe (baris 29..87, sebelum export default function)
const fnStartIdx = src.indexOf('export default function NalarPlayAdminPage');
const typeStartIdx = src.indexOf('type AdminTab');
if (fnStartIdx === -1 || typeStartIdx === -1) {
  throw new Error('Gagal menemukan batas deklarasi tipe atau NalarPlayAdminPage.');
}

const rawTypesBlock = src.slice(typeStartIdx, fnStartIdx).trim();
const exportedTypesBlock = rawTypesBlock
  .replace(/^type AdminTab/m, 'export type AdminTab')
  .replace(/^interface GatewayConfig/m, 'export interface GatewayConfig')
  .replace(/^interface PortalGame/m, 'export interface PortalGame')
  .replace(/^interface AdminUserRow/m, 'export interface AdminUserRow')
  .replace(/^interface TopupTxRow/m, 'export interface TopupTxRow')
  .replace(/^type AdminActionModal/m, 'export type AdminActionModal');

fs.writeFileSync(
  'src/components/admin/adminTypes.ts',
  `${exportedTypesBlock}\n`
);
console.log('✓ Dibuat: src/components/admin/adminTypes.ts');

// 2. Scanner kurung kurawal seimbang untuk mengekstrak blok JSX {cond && ( ... )}
function extractBalancedBraceBlock(code, markerRegex) {
  const match = markerRegex.exec(code);
  if (!match) return null;
  const startBrace = match.index;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = startBrace; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];
    const prev = code[i - 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'" && prev !== '\\') inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`' && prev !== '\\') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return {
          start: startBrace,
          end: i + 1,
          fullMatch: code.slice(startBrace, i + 1),
        };
      }
    }
  }
  return null;
}

function unwrapConditionalJsx(fullMatch) {
  const firstParen = fullMatch.indexOf('(');
  const lastParen = fullMatch.lastIndexOf(')');
  if (firstParen === -1 || lastParen === -1 || lastParen <= firstParen) {
    throw new Error('Gagal mengurai isi JSX dalam blok kondisional.');
  }
  return fullMatch.slice(firstParen + 1, lastParen).trim();
}

// 3. Kumpulkan import lucide-react & helper dari bagian atas admin/page.tsx
const headerSlice = src.slice(0, typeStartIdx);
const lucideMatch = headerSlice.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"]lucide-react['"];?/);
const allLucideIcons = lucideMatch
  ? lucideMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  : [];

const extraImports = headerSlice
  .split('\n')
  .filter(
    (line) =>
      line.startsWith('import ') &&
      !line.includes("'react'") &&
      !line.includes('"react"') &&
      !line.includes("'next/link'") &&
      !line.includes('"next/link"') &&
      !line.includes('lucide-react') &&
      !line.includes('AdminModerationPanel')
  );

function buildUsedImports(jsxCode) {
  const usedIcons = allLucideIcons.filter((icon) => {
    const cleanName = icon.includes(' as ') ? icon.split(' as ')[1].trim() : icon;
    return new RegExp(`\\b${cleanName}\\b`).test(jsxCode);
  });

  const usedExtras = extraImports.filter((impLine) => {
    const bracePart = impLine.match(/\{([^}]+)\}/);
    if (!bracePart) return false;
    const names = bracePart[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return names.some((n) => new RegExp(`\\b${n}\\b`).test(jsxCode));
  });

  const iconImportStr =
    usedIcons.length > 0 ? `import {\n  ${usedIcons.join(',\n  ')},\n} from 'lucide-react';\n` : '';
  const extraImportStr = usedExtras.length > 0 ? `${usedExtras.join('\n')}\n` : '';
  return `${iconImportStr}${extraImportStr}`;
}

// Deteksi signature persis handleUploadImage
const uploadSigMatch = src.match(/const handleUploadImage\s*=\s*async\s*\(([^)]*)\)/);
const uploadParams = uploadSigMatch ? uploadSigMatch[1].trim() : 'file: File, target: "thumbnail_url" | "banner_url" | "screenshot"';

// 4. Ekstrak 4 tab + 1 modal konfirmasi
const topupBlock = extractBalancedBraceBlock(src, /\{\s*tab\s*===\s*['"]topup['"]\s*&&\s*\(/);
const gamesBlock = extractBalancedBraceBlock(src, /\{\s*tab\s*===\s*['"]games['"]\s*&&\s*\(/);
const usersBlock = extractBalancedBraceBlock(src, /\{\s*tab\s*===\s*['"]users['"]\s*&&\s*\(/);
const gatewayBlock = extractBalancedBraceBlock(src, /\{\s*tab\s*===\s*['"]gateway['"]\s*&&\s*\(/);
const modalBlock = extractBalancedBraceBlock(src, /\{\s*actionModal\s*&&\s*\(/);

if (!topupBlock || !gamesBlock || !usersBlock || !gatewayBlock || !modalBlock) {
  throw new Error(
    `Blok tab/modal tidak lengkap: topup=${!!topupBlock}, games=${!!gamesBlock}, users=${!!usersBlock}, gateway=${!!gatewayBlock}, modal=${!!modalBlock}`
  );
}

// 5. Tulis masing-masing komponen modular
const topupJsx = unwrapConditionalJsx(topupBlock.fullMatch);
fs.writeFileSync(
  'src/components/admin/AdminTopupTab.tsx',
  `'use client';

import React from 'react';
${buildUsedImports(topupJsx)}import type { AdminActionModal, TopupTxRow } from './adminTypes';

interface AdminTopupTabProps {
  txList: TopupTxRow[];
  filteredTx: TopupTxRow[];
  txSearch: string;
  setTxSearch: React.Dispatch<React.SetStateAction<string>>;
  txStatusFilter: 'all' | 'pending' | 'credited';
  setTxStatusFilter: React.Dispatch<React.SetStateAction<'all' | 'pending' | 'credited'>>;
  txProviderFilter: 'all' | 'midtrans' | 'xendit';
  setTxProviderFilter: React.Dispatch<React.SetStateAction<'all' | 'midtrans' | 'xendit'>>;
  busy: boolean;
  handleCheckGatewayLive: (tx: TopupTxRow) => Promise<void>;
  setActionModal: React.Dispatch<React.SetStateAction<AdminActionModal | null>>;
}

export default function AdminTopupTab({
  txList,
  filteredTx,
  txSearch,
  setTxSearch,
  txStatusFilter,
  setTxStatusFilter,
  txProviderFilter,
  setTxProviderFilter,
  busy,
  handleCheckGatewayLive,
  setActionModal,
}: AdminTopupTabProps) {
  void txList;
  return (
    ${topupJsx}
  );
}
`
);
console.log('✓ Dibuat: src/components/admin/AdminTopupTab.tsx');

const gamesJsx = unwrapConditionalJsx(gamesBlock.fullMatch);
fs.writeFileSync(
  'src/components/admin/AdminGamesTab.tsx',
  `'use client';

import React from 'react';
${buildUsedImports(gamesJsx)}import type { AdminActionModal, PortalGame } from './adminTypes';

interface AdminGamesTabProps {
  games: PortalGame[];
  editingGame: Partial<PortalGame> | null;
  setEditingGame: React.Dispatch<React.SetStateAction<Partial<PortalGame> | null>>;
  newStepText: string;
  setNewStepText: React.Dispatch<React.SetStateAction<string>>;
  uploadingAsset: boolean;
  busy: boolean;
  handleUploadImage: (${uploadParams}) => Promise<void>;
  handleSaveGame: () => Promise<void>;
  setActionModal: React.Dispatch<React.SetStateAction<AdminActionModal | null>>;
}

export default function AdminGamesTab({
  games,
  editingGame,
  setEditingGame,
  newStepText,
  setNewStepText,
  uploadingAsset,
  busy,
  handleUploadImage,
  handleSaveGame,
  setActionModal,
}: AdminGamesTabProps) {
  return (
    ${gamesJsx}
  );
}
`
);
console.log('✓ Dibuat: src/components/admin/AdminGamesTab.tsx');

const usersJsx = unwrapConditionalJsx(usersBlock.fullMatch);
fs.writeFileSync(
  'src/components/admin/AdminUsersTab.tsx',
  `'use client';

import React from 'react';
${buildUsedImports(usersJsx)}import type { AdminActionModal, AdminUserRow } from './adminTypes';

interface AdminUsersTabProps {
  users: AdminUserRow[];
  filteredUsers: AdminUserRow[];
  userSearch: string;
  setUserSearch: React.Dispatch<React.SetStateAction<string>>;
  userFilter: 'all' | 'active24h' | 'banned';
  setUserFilter: React.Dispatch<React.SetStateAction<'all' | 'active24h' | 'banned'>>;
  busy: boolean;
  setActionModal: React.Dispatch<React.SetStateAction<AdminActionModal | null>>;
}

export default function AdminUsersTab({
  users,
  filteredUsers,
  userSearch,
  setUserSearch,
  userFilter,
  setUserFilter,
  busy,
  setActionModal,
}: AdminUsersTabProps) {
  void users;
  return (
    ${usersJsx}
  );
}
`
);
console.log('✓ Dibuat: src/components/admin/AdminUsersTab.tsx');

const gatewayJsx = unwrapConditionalJsx(gatewayBlock.fullMatch);
fs.writeFileSync(
  'src/components/admin/AdminGatewayTab.tsx',
  `'use client';

import React from 'react';
${buildUsedImports(gatewayJsx)}import type { GatewayConfig } from './adminTypes';

interface AdminGatewayTabProps {
  gwConfig: GatewayConfig;
  setGwConfig: React.Dispatch<React.SetStateAction<GatewayConfig>>;
  busy: boolean;
  handleSaveGateway: (next: GatewayConfig) => Promise<void>;
  handleCreateTestTopup: (provider: 'midtrans' | 'xendit') => Promise<void>;
}

export default function AdminGatewayTab({
  gwConfig,
  setGwConfig,
  busy,
  handleSaveGateway,
  handleCreateTestTopup,
}: AdminGatewayTabProps) {
  return (
    ${gatewayJsx}
  );
}
`
);
console.log('✓ Dibuat: src/components/admin/AdminGatewayTab.tsx');

const modalJsx = unwrapConditionalJsx(modalBlock.fullMatch);
fs.writeFileSync(
  'src/components/admin/AdminConfirmModal.tsx',
  `'use client';

import React from 'react';
${buildUsedImports(modalJsx)}import type { AdminActionModal } from './adminTypes';

interface AdminConfirmModalProps {
  actionModal: AdminActionModal | null;
  setActionModal: React.Dispatch<React.SetStateAction<AdminActionModal | null>>;
  busy: boolean;
  executeConfirmModal: () => Promise<void>;
}

export default function AdminConfirmModal({
  actionModal,
  setActionModal,
  busy,
  executeConfirmModal,
}: AdminConfirmModalProps) {
  if (!actionModal) return null;
  return (
    ${modalJsx}
  );
}
`
);
console.log('✓ Dibuat: src/components/admin/AdminConfirmModal.tsx');

// 6. Rakit ulang src/app/admin/page.tsx yang ringkas sebagai orkestrator
const replacements = [
  {
    start: topupBlock.start,
    end: topupBlock.end,
    text: `{tab === 'topup' && (
          <AdminTopupTab
            txList={txList}
            filteredTx={filteredTx}
            txSearch={txSearch}
            setTxSearch={setTxSearch}
            txStatusFilter={txStatusFilter}
            setTxStatusFilter={setTxStatusFilter}
            txProviderFilter={txProviderFilter}
            setTxProviderFilter={setTxProviderFilter}
            busy={busy}
            handleCheckGatewayLive={handleCheckGatewayLive}
            setActionModal={setActionModal}
          />
        )}`,
  },
  {
    start: gamesBlock.start,
    end: gamesBlock.end,
    text: `{tab === 'games' && (
          <AdminGamesTab
            games={games}
            editingGame={editingGame}
            setEditingGame={setEditingGame}
            newStepText={newStepText}
            setNewStepText={setNewStepText}
            uploadingAsset={uploadingAsset}
            busy={busy}
            handleUploadImage={handleUploadImage}
            handleSaveGame={handleSaveGame}
            setActionModal={setActionModal}
          />
        )}`,
  },
  {
    start: usersBlock.start,
    end: usersBlock.end,
    text: `{tab === 'users' && (
          <AdminUsersTab
            users={users}
            filteredUsers={filteredUsers}
            userSearch={userSearch}
            setUserSearch={setUserSearch}
            userFilter={userFilter}
            setUserFilter={setUserFilter}
            busy={busy}
            setActionModal={setActionModal}
          />
        )}`,
  },
  {
    start: gatewayBlock.start,
    end: gatewayBlock.end,
    text: `{tab === 'gateway' && (
          <AdminGatewayTab
            gwConfig={gwConfig}
            setGwConfig={setGwConfig}
            busy={busy}
            handleSaveGateway={handleSaveGateway}
            handleCreateTestTopup={handleCreateTestTopup}
          />
        )}`,
  },
  {
    start: modalBlock.start,
    end: modalBlock.end,
    text: `<AdminConfirmModal
        actionModal={actionModal}
        setActionModal={setActionModal}
        busy={busy}
        executeConfirmModal={executeConfirmModal}
      />`,
  },
].sort((a, b) => b.start - a.start);

let refactored = src;
for (const rep of replacements) {
  refactored = refactored.slice(0, rep.start) + rep.text + refactored.slice(rep.end);
}

// Ganti deklarasi tipe lokal dengan import dari @/components/admin/adminTypes
const newTypeStart = refactored.indexOf('type AdminTab');
const newFnStart = refactored.indexOf('export default function NalarPlayAdminPage');
const modularImports = `import AdminTopupTab from '@/components/admin/AdminTopupTab';
import AdminGamesTab from '@/components/admin/AdminGamesTab';
import AdminUsersTab from '@/components/admin/AdminUsersTab';
import AdminGatewayTab from '@/components/admin/AdminGatewayTab';
import AdminConfirmModal from '@/components/admin/AdminConfirmModal';
import type {
  AdminActionModal,
  AdminTab,
  AdminUserRow,
  GatewayConfig,
  PortalGame,
  TopupTxRow,
} from '@/components/admin/adminTypes';

`;

refactored =
  refactored.slice(0, newTypeStart) + modularImports + refactored.slice(newFnStart);

fs.writeFileSync(adminPath, refactored);
console.log(`✓ Selesai! Baris baru src/app/admin/page.tsx: ${refactored.split('\n').length} baris`);
