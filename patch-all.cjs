const fs = require('fs');

const gamePath = 'src/components/games/JuraganIspGame.tsx';
const canvasPath = 'src/components/games/juragan-isp/IspWorld3DCanvas.tsx';

if (!fs.existsSync(gamePath)) {
  console.error('❌ File tidak ditemukan:', gamePath);
  process.exit(1);
}

// Pulihkan IspWorld3DCanvas.tsx jika skrip sebelumnya menyisipkan sceneRef yang tidak cocok
if (fs.existsSync(canvasPath)) {
  const canvasRaw = fs.readFileSync(canvasPath, 'utf8');
  if (canvasRaw.includes('sceneRef.current') && fs.existsSync(`${canvasPath}.bak`)) {
    fs.copyFileSync(`${canvasPath}.bak`, canvasPath);
    console.log('♻️ IspWorld3DCanvas.tsx dipulihkan ke versi bersih.');
  }
}

let code = fs.readFileSync(gamePath, 'utf8');
fs.copyFileSync(gamePath, `${gamePath}.pre-full.bak`);
let applied = 0;

// 1. Pastikan import fungsi dari isp-expansion-engine tersedia
const neededImports = [
  'calculateCacheSavingsRatio',
  'evaluateOpticalPowerBudget',
  'evaluateRouteHazardChance',
  'processB2BWeeklyPayouts',
];
const importRegex = /import\s*\{([\s\S]*?)\}\s*from\s*['"]\.\/juragan-isp\/isp-expansion-engine['"];/;
if (importRegex.test(code)) {
  code = code.replace(importRegex, (_, list) => {
    const items = list.split(',').map((s) => s.trim()).filter(Boolean);
    const merged = Array.from(new Set([...items, ...neededImports]));
    return `import {\n  ${merged.join(',\n  ')},\n} from './juragan-isp/isp-expansion-engine';`;
  });
  applied++;
} else {
  code = code.replace(
    /(import[^\n]+\n)/,
    `$1import {\n  ${neededImports.join(',\n  ')},\n} from './juragan-isp/isp-expansion-engine';\n`
  );
  applied++;
}

// 2. Sinkronkan kalkulasi keuangan mingguan (B2B, diskon Cache GGC/Steam, bebas sewa HDPE)
const oldFinanceBlock = `  const weeklyIncome = game.customers
    .filter((c) => c.status === 'active' && !c.isolatedOnOdp)
    .reduce((sum, c) => sum + customerWeeklyRevenue(c), 0);
  const rentedPolesCount = game.poles.filter((p) => p.unlocked && p.poleType !== 'mandiri').length;
  const weeklyPoleRent = rentedPolesCount * POLE_RENT_WEEKLY;
  const weeklySalary = game.technicians.reduce(
    (sum, t) => sum + (TECHNICIAN_SPECS[t.role]?.weeklySalary ?? 200000),
    0,
  );
  const weeklyCost = game.upstreamMbps * 600 + weeklyPoleRent + weeklySalary + (game.bgpBackupActive ? 75000 : 0);
  const weeklyNet = weeklyIncome - weeklyCost;`;

const altFinanceBlock = oldFinanceBlock.replace(
  `p.poleType !== 'mandiri'`,
  `p.poleType === 'sewa'`
);

const newFinanceBlock = `  const retailWeeklyIncome = game.customers
    .filter((c) => c.status === 'active' && !c.isolatedOnOdp)
    .reduce((sum, c) => sum + customerWeeklyRevenue(c), 0);
  const b2bWeeklyIncome = processB2BWeeklyPayouts(
    game.expansion.b2bContracts,
    !game.backboneCut && !game.expansion.ddosAttack?.active,
    game.expansion.vipNocPassDaysLeft > 0,
  ).netIncome;
  const weeklyIncome = retailWeeklyIncome + b2bWeeklyIncome;
  const rentedPolesCount = game.poles.filter(
    (p) => p.unlocked && p.poleType !== 'mandiri' && p.poleType !== 'ducting_hdpe',
  ).length;
  const weeklyPoleRent = rentedPolesCount * POLE_RENT_WEEKLY;
  const weeklySalary = game.technicians.reduce(
    (sum, t) => sum + (TECHNICIAN_SPECS[t.role]?.weeklySalary ?? 200000),
    0,
  );
  const cacheSavingsRatio = calculateCacheSavingsRatio(
    game.expansion.hasGoogleGlobalCache,
    game.expansion.hasSteamCache,
  );
  const upstreamWeeklyCost = Math.round(game.upstreamMbps * 600 * (1 - cacheSavingsRatio));
  const weeklyCost =
    upstreamWeeklyCost + weeklyPoleRent + weeklySalary + (game.bgpBackupActive ? 75000 : 0);
  const weeklyNet = weeklyIncome - weeklyCost;`;

if (code.includes(oldFinanceBlock)) {
  code = code.replace(oldFinanceBlock, newFinanceBlock);
  applied++;
} else if (code.includes(altFinanceBlock)) {
  code = code.replace(altFinanceBlock, newFinanceBlock);
  applied++;
}

// 3. Perbarui rincian Laci Laporan
const oldReportBlock = `                  <div className="rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Langganan & Add-On (Semua Wilayah)</span>
                      <span className="text-emerald-700">+{rupiah(weeklyIncome)}</span>
                    </div>
                    <div className="mt-1 flex justify-between">
                      <span>Bandwidth Upstream ({game.upstreamMbps} Mbps)</span>
                      <span className="text-rose-600">-{rupiah(game.upstreamMbps * 600)}</span>
                    </div>`;

const newReportBlock = `                  <div className="rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Langganan & Add-On (Semua Wilayah)</span>
                      <span className="text-emerald-700">+{rupiah(retailWeeklyIncome)}</span>
                    </div>
                    {b2bWeeklyIncome > 0 && (
                      <div className="mt-1 flex justify-between">
                        <span>Kontrak SLA B2B</span>
                        <span className="text-emerald-700">+{rupiah(b2bWeeklyIncome)}</span>
                      </div>
                    )}
                    <div className="mt-1 flex justify-between">
                      <span>
                        Bandwidth Upstream ({game.upstreamMbps} Mbps)
                        {cacheSavingsRatio > 0 ? \` (-\${Math.round(cacheSavingsRatio * 100)}% Cache)\` : ''}
                      </span>
                      <span className="text-rose-600">-{rupiah(upstreamWeeklyCost)}</span>
                    </div>`;

if (code.includes(oldReportBlock)) {
  code = code.replace(oldReportBlock, newReportBlock);
  applied++;
}

// 4. Tambahkan handler convertPoleToHdpe setelah buyoutPoleOwnership
const buyoutAnchor = `    setNotice('Tiang kini menjadi milik mandiri & bebas biaya sewa mingguan!');
  };`;
const hdpeHandler = `${buyoutAnchor}

  const HDPE_CONVERSION_COST = 450000;
  const convertPoleToHdpe = (p: Pole) => {
    if (p.poleType === 'ducting_hdpe') return;
    if (!game.expansion.hdpePermitUnlocked) {
      return setNotice('Buka Izin Galian Ducting HDPE di menu Ekspansi terlebih dahulu.');
    }
    if (game.cash < HDPE_CONVERSION_COST) {
      return setNotice(\`Kas tidak cukup (butuh \${rupiah(HDPE_CONVERSION_COST)}).\`);
    }
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - HDPE_CONVERSION_COST,
          poles: game.poles.map((x) =>
            x.id === p.id ? { ...x, poleType: 'ducting_hdpe' } : x,
          ),
        },
        \`🚧 Tanam Kabel Bawah Tanah (Ducting HDPE) di \${p.label ?? p.id}\`,
      ),
    );
    setNotice('Kabel ditanam ke pipa HDPE bawah tanah (bebas sewa & anti-badai)!');
  };`;

if (code.includes(buyoutAnchor) && !code.includes('convertPoleToHdpe')) {
  code = code.replace(buyoutAnchor, hdpeHandler);
  applied++;
}

// 5. Tambahkan status & tombol Ducting HDPE di Laci Tiang
const oldPoleVars = `                    const canUpgradeOdp = p.unlocked && p.hasOdp && cap < 16;
                    const isMandiri = p.poleType === 'mandiri';`;
const newPoleVars = `                    const canUpgradeOdp = p.unlocked && p.hasOdp && cap < 16;
                    const isMandiri = p.poleType === 'mandiri';
                    const isHdpe = p.poleType === 'ducting_hdpe';
                    const hazardPct = (
                      evaluateRouteHazardChance(
                        (p.poleType ?? 'sewa') as 'sewa' | 'mandiri' | 'ducting_hdpe',
                        game.weather as WeatherType,
                        game.technicians.some((t) => t.role === 'maintenance'),
                      ) * 100
                    ).toFixed(2);`;

if (code.includes(oldPoleVars)) {
  code = code.replace(oldPoleVars, newPoleVars);
  applied++;
}

const oldPoleBadge = `                                  className={\`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black \${
                                    isMandiri
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }\`}
                                >
                                  {isMandiri ? 'Mandiri' : 'Sewa 25rb/mgg'}
                                </span>`;

const newPoleBadge = `                                  className={\`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black \${
                                    isHdpe
                                      ? 'bg-cyan-100 text-cyan-900'
                                      : isMandiri
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }\`}
                                >
                                  {isHdpe
                                    ? \`Ducting HDPE • \${hazardPct}%\`
                                    : isMandiri
                                      ? \`Mandiri • \${hazardPct}%\`
                                      : \`Sewa 25rb/mgg • \${hazardPct}%\`}
                                </span>`;

if (code.includes(oldPoleBadge)) {
  code = code.replace(oldPoleBadge, newPoleBadge);
  applied++;
}

const oldPoleActions = `                        {p.unlocked && (!isMandiri || canUpgradeOdp) && (
                          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                            {canUpgradeOdp && (
                              <button
                                type="button"
                                disabled={game.cash < ODP_UPGRADE_COST}
                                onClick={() => upgradeOdpCapacity(p)}
                                className="rounded-lg border border-[#0B1E22] bg-sky-200 px-2.5 py-1 text-[10px] font-black text-[#0B1E22] disabled:opacity-40"
                              >
                                Upgrade ODP 1:16 ({rupiahShort(ODP_UPGRADE_COST).replace('+', '')})
                              </button>
                            )}
                            {!isMandiri && (
                              <button
                                type="button"
                                disabled={game.cash < POLE_BUYOUT_COST}
                                onClick={() => buyoutPoleOwnership(p)}
                                className="rounded-lg border border-[#0B1E22] bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-950 disabled:opacity-40"
                              >
                                Beli Putus Mandiri ({rupiahShort(POLE_BUYOUT_COST).replace('+', '')})
                              </button>
                            )}
                          </div>
                        )}`;

const newPoleActions = `                        {p.unlocked && (!isHdpe || canUpgradeOdp) && (
                          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                            {canUpgradeOdp && (
                              <button
                                type="button"
                                disabled={game.cash < ODP_UPGRADE_COST}
                                onClick={() => upgradeOdpCapacity(p)}
                                className="rounded-lg border border-[#0B1E22] bg-sky-200 px-2.5 py-1 text-[10px] font-black text-[#0B1E22] disabled:opacity-40"
                              >
                                Upgrade ODP 1:16 ({rupiahShort(ODP_UPGRADE_COST).replace('+', '')})
                              </button>
                            )}
                            {!isMandiri && !isHdpe && (
                              <button
                                type="button"
                                disabled={game.cash < POLE_BUYOUT_COST}
                                onClick={() => buyoutPoleOwnership(p)}
                                className="rounded-lg border border-[#0B1E22] bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-950 disabled:opacity-40"
                              >
                                Beli Putus Mandiri ({rupiahShort(POLE_BUYOUT_COST).replace('+', '')})
                              </button>
                            )}
                            {!isHdpe && (
                              <button
                                type="button"
                                disabled={!game.expansion.hdpePermitUnlocked || game.cash < HDPE_CONVERSION_COST}
                                onClick={() => convertPoleToHdpe(p)}
                                className="rounded-lg border border-[#0B1E22] bg-cyan-200 px-2.5 py-1 text-[10px] font-black text-cyan-950 disabled:opacity-40"
                              >
                                {game.expansion.hdpePermitUnlocked
                                  ? \`Tanam HDPE (\${rupiahShort(HDPE_CONVERSION_COST).replace('+', '')})\`
                                  : 'HDPE (Buka Izin di Ekspansi)'}
                              </button>
                            )}
                          </div>
                        )}`;

if (code.includes(oldPoleActions)) {
  code = code.replace(oldPoleActions, newPoleActions);
  applied++;
}

// 6. Hubungkan evaluateOpticalPowerBudget saat tarik kabel baru
const oldAttenLine = `            attenuationDbm: attenuation(totalFromNoc) - penaltyDbm,`;
const newAttenLine = `            attenuationDbm:
              evaluateOpticalPowerBudget(
                totalFromNoc,
                (sourcePole?.odpCapacity ?? 8) >= 16 ? '1:16' : '1:8',
                game.oltLevel ?? 1,
                game.weather as WeatherType,
              ).rxDbm - penaltyDbm,`;

if (code.includes(oldAttenLine)) {
  code = code.replace(oldAttenLine, newAttenLine);
  applied++;
}

// 7. Perbaiki fallback avgAttenuationDbm saat 0 pelanggan aktif & naikkan oltLevel pada perk 100G
const oldAvgDbm = `          avgAttenuationDbm={
            game.customers.filter((c) => c.status === 'active').reduce((s, c) => s + (c.attenuationDbm ?? -18.5), 0) /
            Math.max(1, game.customers.filter((c) => c.status === 'active').length)
          }`;
const newAvgDbm = `          avgAttenuationDbm={(() => {
            const act = game.customers.filter((c) => c.status === 'active');
            return act.length === 0
              ? -18.5
              : act.reduce((s, c) => s + (c.attenuationDbm ?? -18.5), 0) / act.length;
          })()}`;

if (code.includes(oldAvgDbm)) {
  code = code.replace(oldAvgDbm, newAvgDbm);
  applied++;
}

const oldOltPerk = `              } else if (itemId === 'olt_100g_upgrade') {
                next.upstreamMbps += 500;
                next.expansion = { ...next.expansion, olt100gUnlocked: true };`;
const newOltPerk = `              } else if (itemId === 'olt_100g_upgrade') {
                next.upstreamMbps += 500;
                next.oltLevel = Math.max(next.oltLevel ?? 1, 4);
                next.expansion = { ...next.expansion, olt100gUnlocked: true };`;

if (code.includes(oldOltPerk)) {
  code = code.replace(oldOltPerk, newOltPerk);
  applied++;
}

fs.writeFileSync(gamePath, code, 'utf8');
console.log(`✅ Selesai! ${applied} bagian berhasil diterapkan ke ${gamePath}`);
