import { design } from '../../src/gift.ts'

self.onmessage = ({ data }) => {
  try {
    const { round, pieces, postmark, pack } = design(data)
    self.postMessage({ round, pieces, postmark, pack })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
