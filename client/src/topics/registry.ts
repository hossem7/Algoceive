import type { ComponentType } from 'react'

export type TopicMeta = {
  slug: string
  title: string
  summary: string
  order: number
  /** Problem slugs this topic is worth practising on. */
  related?: string[]
}

type TopicModule = {
  meta: TopicMeta
  default: ComponentType<{ components?: Record<string, unknown> }>
}

export type Topic = TopicMeta & {
  Component: TopicModule['default']
}

/*
  Topics are compiled into the bundle rather than fetched, because MDX is
  JSX and has to go through the bundler. They are small and there are few
  of them, so eager loading keeps this simple. If the Learn section grows
  past a few dozen topics, switch to lazy glob plus React.lazy.
*/
const modules = import.meta.glob<TopicModule>('../../../content/topics/*.mdx', {
  eager: true,
})

export const topics: Topic[] = Object.values(modules)
  .map((module) => ({ ...module.meta, Component: module.default }))
  .sort((a, b) => a.order - b.order)

export const findTopic = (slug: string): Topic | null =>
  topics.find((topic) => topic.slug === slug) ?? null
