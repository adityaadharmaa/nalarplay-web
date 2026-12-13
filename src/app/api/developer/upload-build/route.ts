import { NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

const MAX_ZIP_BYTES = 45 * 1024 * 1024; // 45 MB
const MAX_FILES_IN_ZIP = 300;

function detectMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.wasm')) return 'application/wasm';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.ttf')) return 'font/ttf';
  return 'application/octet-stream';
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ error: 'Sesi login tidak ditemukan.' }, { status: 401 });
    }

    const adminSb = getSupabaseAdmin();
    const {
      data: { user },
      error: userErr,
    } = await adminSb.auth.getUser(token);

    if (userErr || !user || !user.email) {
      return NextResponse.json(
        { error: 'Wajib login dengan akun Google untuk mengunggah game.' },
        { status: 401 }
      );
    }

    const { data: prof } = await adminSb
      .from('profiles')
      .select('username, is_banned')
      .eq('id', user.id)
      .maybeSingle();

    if (prof?.is_banned) {
      return NextResponse.json({ error: 'Akun kamu sedang dibekukan.' }, { status: 403 });
    }

    const formData = await req.formData();
    const zipFile = formData.get('zipFile') as File | null;
    const thumbnailFile = formData.get('thumbnail') as File | null;
    const title = String(formData.get('title') || '').trim();
    const rawSlug = String(formData.get('slug') || '').trim();
    const category = String(formData.get('category') || 'Simulasi Bisnis').trim();
    const tagline = String(formData.get('tagline') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const orientation =
      String(formData.get('orientation') || 'portrait') === 'landscape' ? 'landscape' : 'portrait';
    const engineType = String(formData.get('engineType') || 'HTML5 / 3D WebGL').trim();
    const version = String(formData.get('version') || '1.0.0').trim() || '1.0.0';

    if (!title) {
      return NextResponse.json({ error: 'Judul game wajib diisi.' }, { status: 400 });
    }
    if (!zipFile) {
      return NextResponse.json({ error: 'File build .zip wajib dilampirkan.' }, { status: 400 });
    }
    if (zipFile.size > MAX_ZIP_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran file .zip maksimal 45 MB.' },
        { status: 400 }
      );
    }

    const slug = slugify(rawSlug || title) || `game-${Date.now().toString(36)}`;

    // Cek kepemilikan jika slug sudah ada
    const { data: existingGame } = await adminSb
      .from('games')
      .select('id, developer_id, thumbnail_url')
      .eq('slug', slug)
      .maybeSingle();

    if (
      existingGame &&
      existingGame.developer_id &&
      existingGame.developer_id !== user.id &&
      user.email.toLowerCase() !== 'nalarplays@gmail.com'
    ) {
      return NextResponse.json(
        { error: `Slug "${slug}" sudah dipakai oleh developer lain. Gunakan nama/slug berbeda.` },
        { status: 409 }
      );
    }

    const arrayBuffer = await zipFile.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const validEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
    zip.forEach((relativePath, entry) => {
      if (entry.dir) return;
      if (
        relativePath.startsWith('__MACOSX/') ||
        relativePath.includes('/.DS_Store') ||
        relativePath === '.DS_Store' ||
        relativePath.includes('..')
      ) {
        return;
      }
      validEntries.push({ path: relativePath, entry });
    });

    if (validEntries.length === 0) {
      return NextResponse.json({ error: 'File .zip kosong.' }, { status: 400 });
    }
    if (validEntries.length > MAX_FILES_IN_ZIP) {
      return NextResponse.json(
        { error: `Terlalu banyak file dalam .zip (maksimal ${MAX_FILES_IN_ZIP} file).` },
        { status: 400 }
      );
    }

    // Jika semua file dibungkus dalam 1 folder induk (misal my-game/index.html), kupas prefix foldernya otomatis
    const firstSegments = new Set(
      validEntries.map((item) => (item.path.includes('/') ? item.path.split('/')[0] : ''))
    );
    const singleRootFolder =
      firstSegments.size === 1 && !firstSegments.has('') ? Array.from(firstSegments)[0] : '';

    const normalizedEntries = validEntries.map((item) => ({
      cleanPath: singleRootFolder
        ? item.path.slice(singleRootFolder.length + 1)
        : item.path,
      entry: item.entry,
    }));

    const hasIndexHtml = normalizedEntries.some(
      (item) => item.cleanPath.toLowerCase() === 'index.html'
    );
    if (!hasIndexHtml) {
      return NextResponse.json(
        {
          error:
            'File index.html tidak ditemukan di root paket .zip. Pastikan index.html berada di folder utama build.',
        },
        { status: 400 }
      );
    }

    const buildVersionFolder = `builds/${slug}/v-${Date.now()}`;

    // Upload semua file hasil ekstraksi ke Supabase Storage (game-assets)
    for (const item of normalizedEntries) {
      const fileBuffer = await item.entry.async('uint8array');
      const storagePath = `${buildVersionFolder}/${item.cleanPath}`;
      const contentType = detectMimeType(item.cleanPath);

      const { error: uploadErr } = await adminSb.storage
        .from('game-assets')
        .upload(storagePath, fileBuffer, {
          contentType,
          upsert: true,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `Gagal mengunggah ${item.cleanPath}: ${uploadErr.message}` },
          { status: 500 }
        );
      }
    }

    const { data: indexPublic } = adminSb.storage
      .from('game-assets')
      .getPublicUrl(`${buildVersionFolder}/index.html`);
    const buildUrl = indexPublic.publicUrl;

    let thumbnailUrl = existingGame?.thumbnail_url || null;
    if (thumbnailFile && thumbnailFile.size > 0) {
      const ext = thumbnailFile.name.split('.').pop() || 'png';
      const thumbPath = `covers/${slug}-${Date.now()}.${ext}`;
      const thumbBuf = new Uint8Array(await thumbnailFile.arrayBuffer());
      const { error: thumbErr } = await adminSb.storage
        .from('game-assets')
        .upload(thumbPath, thumbBuf, {
          contentType: thumbnailFile.type || 'image/png',
          upsert: true,
        });
      if (!thumbErr) {
        const { data: thumbPub } = adminSb.storage.from('game-assets').getPublicUrl(thumbPath);
        thumbnailUrl = thumbPub.publicUrl;
      }
    }

    const devName =
      String(prof?.username || '').trim() ||
      (user.email ? user.email.split('@')[0] : 'Developer NalarPlay');

    const isOfficialAdmin = user.email.toLowerCase() === 'nalarplays@gmail.com';
    const nextReviewStatus = isOfficialAdmin ? 'approved' : 'pending_review';
    const nextStatus = isOfficialAdmin ? 'published' : 'coming_soon';

    const payload = {
      slug,
      title,
      tagline: tagline || `Game ${engineType} oleh ${devName}`,
      category: category || 'Simulasi Bisnis',
      description: description || `Simulasi interaktif ${title} di portal NalarPlay.`,
      thumbnail_url: thumbnailUrl,
      build_url: buildUrl,
      orientation,
      engine_type: engineType,
      version,
      developer_id: user.id,
      developer_name: devName,
      review_status: nextReviewStatus,
      status: nextStatus,
    };

    if (existingGame?.id) {
      const { error: updErr } = await adminSb
        .from('games')
        .update(payload)
        .eq('id', existingGame.id);
      if (updErr) throw new Error(updErr.message);
    } else {
      const { error: insErr } = await adminSb.from('games').insert(payload);
      if (insErr) throw new Error(insErr.message);
    }

    return NextResponse.json({
      success: true,
      slug,
      buildUrl,
      reviewStatus: nextReviewStatus,
      filesExtracted: normalizedEntries.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses build.' },
      { status: 500 }
    );
  }
}
