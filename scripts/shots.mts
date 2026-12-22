import { bySel, pointerAway, sendMessage, type Pilot } from '@miorin/dsh-plugin-shots'

const card = bySel('.dsh-mmd-card')

export default {
  locales: ['zh', 'en'],
  model: ({ pick }) => ({
    reply: [
      pick('发布流程如下：', 'Here is the release flow:'),
      '',
      '```mermaid',
      'flowchart LR',
      `  A[${pick('核对界面', 'Check the interface')}] --> B{${pick('截图一致？', 'Screenshots match?')}}`,
      `  B -->|${pick('是', 'Yes')}| C[${pick('整理发布说明', 'Write release notes')}]`,
      `  B -->|${pick('否', 'No')}| D[${pick('重新截图', 'Take new screenshots')}]`,
      '  D --> B',
      `  C --> E([${pick('发布', 'Release')}])`,
      '```',
    ].join('\n'),
  }),
  scenes: [{
    id: 'main',
    async capture(page, { locale, pick }) {
      if (!await page.eval(`Boolean(${card})`)) {
        await sendMessage(page, pick('画出发布流程。', 'Draw the release flow.'), locale)
      }
      await pointerAway(page)
      const witness = await page.waitFor(`(() => {
        const el = ${card}
        const svg = el?.querySelector('svg:not(button svg)')
        if (el?.dataset.mermaidStatus !== 'ready' && el?.querySelector('[data-mermaid-status="ready"]') === null) return false
        return svg ? { nodes: [...el.querySelectorAll('svg text')].map(text => text.textContent.trim()).filter(Boolean) } : false
      })()`, 40_000)
      return { finder: card, padding: 16, witness }
    },
  }],
} satisfies Pilot
