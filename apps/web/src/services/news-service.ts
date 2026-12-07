import { getDb } from "@/lib/db"
import { news, categories, postNews, scheduledPosts } from "@noticias/database"
import { eq, desc, and, sql, inArray } from "drizzle-orm"

const NEWSAPI_BASE_URL = "https://newsapi.org/v2"
const NEWSAPI_KEY = process.env.VITE_NEWSAPI_KEY || process.env.NEXT_PUBLIC_NEWSAPI_KEY

// /top-headlines does not support a `language` param, so map category -> Spanish keywords for /everything
const CATEGORY_QUERY_MAP: Record<string, string> = {
  business: "negocios OR economía OR finanzas",
  technology: "tecnología",
  science: "ciencia",
  health: "salud",
  general: "noticias",
  sports: "deportes",
  entertainment: "entretenimiento",
}

export async function fetchNewsFromAPI(options: {
  category?: string
  country?: string
  pageSize?: number
  page?: number
  query?: string
  language?: string
} = {}) {
  const { category = "technology", country = "", pageSize = 20, page = 1, query = "", language = "" } = options

  // /top-headlines doesn't support language. When a language is requested without an explicit
  // query, use /everything with a category keyword so Spanish-language results are returned.
  if (!query && language && category) {
    return fetchNewsFromAPI({
      category: undefined,
      query: CATEGORY_QUERY_MAP[category] || category,
      pageSize,
      page,
      language,
    })
  }

  // Use /everything if query provided, otherwise /top-headlines
  const isTopHeadlines = !query
  const params = new URLSearchParams({
    apiKey: NEWSAPI_KEY || "",
    pageSize: pageSize.toString(),
    page: page.toString(),
  })

  if (category && isTopHeadlines) params.set("category", category)
  if (country && isTopHeadlines) params.set("country", country)
  if (query) params.set("q", query)
  if (language) params.set("language", language)
  if (!isTopHeadlines) params.set("sortBy", "publishedAt")

  const endpoint = isTopHeadlines ? `${NEWSAPI_BASE_URL}/top-headlines` : `${NEWSAPI_BASE_URL}/everything`

  const response = await fetch(`${endpoint}?${params}`)
  if (!response.ok) throw new Error(`NewsAPI error: ${response.status}`)

  const data = await response.json()
  if (data.status !== "ok") throw new Error(`NewsAPI error: ${data.message}`)

  return data.articles || []
}

export async function searchNewsEverything(query: string, pageSize: number = 20, language: string = "es") {
  const params = new URLSearchParams({
    apiKey: NEWSAPI_KEY || "",
    q: query,
    pageSize: pageSize.toString(),
    language,
    sortBy: "relevancy",
  })

  const response = await fetch(`${NEWSAPI_BASE_URL}/everything?${params}`)
  if (!response.ok) throw new Error(`NewsAPI error: ${response.status}`)
  const data = await response.json()
  if (data.status !== "ok") throw new Error(`NewsAPI error: ${data.message}`)
  return data.articles || []
}

export async function getNewsFromDatabase(options: {
  userId?: string | null
  categoryId?: number | null
  limit?: number
  offset?: number
  processed?: boolean | null
} = {}) {
  const { userId = null, categoryId = null, limit = 20, offset = 0, processed = true } = options

  const conditions = []
  if (userId) conditions.push(eq(news.userId, userId))
  if (categoryId) conditions.push(eq(news.categoryId, categoryId))
  if (processed !== null) conditions.push(eq(news.isProcessed, processed))

  const db = getDb()
  const query = db
    .select()
    .from(news)
    .leftJoin(categories, eq(news.categoryId, categories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(news.publishedAt))
    .limit(limit)
    .offset(offset)

  const result = await query
  return result.map((r) => ({ ...r.news, category: r.categories }))
}

export async function processAndSaveNews(articles: any[], categoryId: number, language?: string, userId?: string) {
  const db = getDb()
  const processedNews = []

  for (const article of articles) {
    const existing = await db
      .select({ id: news.id })
      .from(news)
      .where(userId
        ? and(eq(news.userId, userId), eq(news.sourceUrl, article.url))
        : eq(news.sourceUrl, article.url))
      .limit(1)

    if (existing.length > 0) continue

    const [inserted] = await db
      .insert(news)
      .values({
        userId: userId || null,
        categoryId,
        title: article.title || "Sin título",
        sourceUrl: article.url,
        imageUrl: article.urlToImage,
        sourceName: article.source?.name || "Fuente desconocida",
        publishedAt: article.publishedAt ? new Date(article.publishedAt) : new Date(),
        summary: article.description,
        language: language || "es",
        isProcessed: false,
      })
      .returning()

    processedNews.push(inserted)
  }

  return processedNews
}

export async function markNewsAsProcessed(newsIds: number[], userId?: string) {
  const db = getDb()
  await db
    .update(news)
    .set({ isProcessed: true })
    .where(userId
      ? and(eq(news.userId, userId), inArray(news.id, newsIds))
      : inArray(news.id, newsIds))
}

export async function deleteUserNews(userId: string) {
  const db = getDb()
  await db.delete(news).where(eq(news.userId, userId))
}

export async function deleteUserNewsByCategory(userId: string, categoryId: number) {
  const db = getDb()
  await db.delete(news).where(and(eq(news.userId, userId), eq(news.categoryId, categoryId)))
}

export async function getPublishedNewsIds(userId: string): Promise<number[]> {
  const db = getDb()
  const rows = await db
    .select({ newsId: postNews.newsId })
    .from(postNews)
    .innerJoin(scheduledPosts, eq(postNews.postId, scheduledPosts.id))
    .where(and(eq(scheduledPosts.status, "published"), eq(scheduledPosts.userId, userId)))
  return rows.map((r) => r.newsId)
}
