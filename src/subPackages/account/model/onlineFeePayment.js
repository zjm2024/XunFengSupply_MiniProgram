export function createOnlineFeePayment({ read, create, close, apply }) {
  let generation = 0
  let busy = false
  let active = true
  async function run(action) {
    if (!active || busy) return
    const current = generation
    busy = true
    try {
      const result = await action()
      if (active && current === generation) { apply(result); return result }
    } finally { if (current === generation) busy = false }
  }
  return {
    query: () => run(read),
    pay: (version, channel) => run(() => create(version, channel)),
    close: () => run(close),
    resume() { generation++; busy = false; active = true },
    suspend() { generation++; busy = false; active = false },
  }
}
