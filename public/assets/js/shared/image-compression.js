// Compress on the device. Only avatars may be cropped; slips keep every edge.
async function decode(file) {
    if (typeof createImageBitmap === 'function') {
        try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
        catch { /* Some mobile browsers only support the image element decoder. */ }
    }
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function readDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

function encode(canvas, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob?.size && blob.type === 'image/jpeg'
            ? resolve(blob) : reject(new Error('Unable to encode image.')), 'image/jpeg', quality);
    });
}

async function compress(file, { square, edge, maxBytes, verticalBias = 0.5 }) {
    if (!file.size || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        throw new Error('Choose a valid photo.');
    }
    const image = await decode(file);
    const canvas = document.createElement('canvas');
    try {
        const ctx = canvas.getContext('2d');
        const w = image.naturalWidth || image.width;
        const h = image.naturalHeight || image.height;
        if (!ctx || !w || !h) throw new Error('Cannot read this image.');
        const sw = square ? Math.min(w, h) : w;
        const sh = square ? sw : h;
        const longest = Math.max(sw, sh);
        for (let size = Math.min(edge, longest); size > 0; size = Math.floor(size * 0.8)) {
            canvas.width = Math.max(1, Math.round(sw * size / longest));
            canvas.height = Math.max(1, Math.round(sh * size / longest));
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(image, (w - sw) / 2, (h - sh) * verticalBias, sw, sh, 0, 0, canvas.width, canvas.height);
            for (const quality of square ? [0.9, 0.8, 0.7, 0.6] : [0.92, 0.86, 0.8]) {
                const blob = await encode(canvas, quality);
                if (blob.size <= maxBytes) return { blob, size };
            }
            if (size <= (square ? 160 : 1500)) break;
        }
        throw new Error('Could not reduce the image enough. Please choose another file.');
    } finally {
        image.close?.();
        canvas.width = canvas.height = 0;
    }
}

export async function compressAvatar(file, edge = 512, verticalBias = 0.5) {
    const { blob, size } = await compress(file, { square: true, edge, verticalBias, maxBytes: 95 * 1024 });
    return { dataUrl: await readDataUrl(blob), bytes: blob.size, size };
}

export async function prepareRequisition(file) {
    if (!file) return null;
    if (file.type === 'application/pdf') {
        if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose a PDF up to 5 MB.');
    } else if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Upload a PDF, JPG, PNG or WebP requisition slip.');
    } else {
        const { blob } = await compress(file, { square: false, edge: 2560, maxBytes: 2.5 * 1024 * 1024 });
        if (file.type === 'image/webp' || blob.size < file.size) {
            const name = file.name.replace(/\.[^.]+$/, '').slice(0, 110) + '.jpg';
            return { name, type: blob.type, size: blob.size, data: await readDataUrl(blob) };
        }
    }
    return { name: file.name, type: file.type, size: file.size, data: await readDataUrl(file) };
}
