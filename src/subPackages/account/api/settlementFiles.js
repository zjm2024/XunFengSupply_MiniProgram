const maxBytes = 4 * 1024 * 1024

export function receiptDataUrl(data) {
  if (!data || data.length > Math.ceil(maxBytes / 3) * 4) throw new Error('FILE')
  const mime = data.startsWith('iVBORw0KGgo') ? 'image/png' : data.startsWith('/9j/') ? 'image/jpeg' : ''
  if (!mime) throw new Error('FILE')
  return 'data:' + mime + ';base64,' + data
}

function readImage(path, file, resolve, reject) {
  const done = raw => {
    try {
      const data = String(raw).split(',').pop()
      resolve({ content: data, url: receiptDataUrl(data), path })
    } catch (e) { reject(e) }
  }
  // #ifdef MP-WEIXIN
  uni.getFileSystemManager().readFile({ filePath: path, encoding: 'base64', success: result => done(result.data), fail: reject })
  // #endif
  // #ifdef APP-PLUS
  plus.io.resolveLocalFileSystemURL(path, entry => entry.file(source => {
    if (source.size > maxBytes) return reject(new Error('FILE'))
    const reader = new plus.io.FileReader()
    reader.onerror = reject
    reader.onloadend = event => done(event.target.result)
    reader.readAsDataURL(source)
  }, reject), reject)
  // #endif
  // #ifdef H5
  const reader = new FileReader()
  reader.onerror = reject
  reader.onload = () => done(reader.result)
  if (file instanceof Blob) reader.readAsDataURL(file)
  else fetch(path).then(res => res.blob()).then(blob => reader.readAsDataURL(blob)).catch(reject)
  // #endif
}

export function chooseReceipt() {
  return new Promise((resolve, reject) => {
    uni.chooseImage({
      count: 1, sizeType: ['original'], sourceType: ['album', 'camera'],
      success(result) {
        const file = result.tempFiles[0]
        if (!file || file.size > maxBytes) return reject(new Error('FILE'))
        try { readImage(result.tempFilePaths[0], file, resolve, reject) }
        catch (error) { reject(error) }
      },
      fail: error => /cancel/i.test(error.errMsg || '') ? resolve(null) : reject(error),
    })
  })
}
