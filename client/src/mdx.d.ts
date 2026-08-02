declare module '*.mdx' {
  import type { ComponentType } from 'react'
  import type { TopicMeta } from './topics/registry'

  export const meta: TopicMeta
  const MDXComponent: ComponentType<{ components?: Record<string, unknown> }>
  export default MDXComponent
}
