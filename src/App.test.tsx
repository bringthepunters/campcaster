import React from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import App from './App'

void React

type Site = {
  id: string
  name: string
  parkName: string
  lat: number
  lng: number
  lga?: string | null
  facilities?: Record<string, boolean | null>
}

const withDefaults = { toilets: true, firePits: true }

// Defaults: from 3000, within 3 hours, toilets + fire pits, avoid hot/rainy,
// booked-out hidden. Each fixture except the first breaks exactly one default.
const sampleSites: Site[] = [
  {
    id: 'lerderderg',
    name: 'Lerderderg Gorge Campground',
    parkName: 'Lerderderg State Park',
    lat: -37.55,
    lng: 144.4,
    lga: 'Moorabool Shire',
    facilities: withDefaults,
  },
  {
    id: 'bush-camp',
    name: 'Basic Bush Camp',
    parkName: 'Kinglake National Park',
    lat: -37.5,
    lng: 145.3,
    lga: 'Murrindindi Shire',
    facilities: { toilets: true, firePits: false },
  },
  {
    id: 'mildura',
    name: 'Mildura Riverside Campground',
    parkName: 'Murray-Sunset National Park',
    lat: -34.18,
    lng: 142.16,
    lga: 'Mildura Rural City',
    facilities: withDefaults,
  },
  {
    id: 'wye-river',
    name: 'Wye River Campground',
    parkName: 'Great Otway National Park',
    lat: -38.637,
    lng: 143.885,
    lga: 'Colac Otway Shire',
    facilities: withDefaults,
  },
  {
    id: 'candlebark',
    name: 'Candlebark Campground',
    parkName: 'Lake Eildon National Park',
    lat: -37.2,
    lng: 145.9,
    lga: 'Mansfield Shire',
    facilities: withDefaults,
  },
]

const postcodeCentroids = {
  '3000': { label: 'Melbourne', lat: -37.8107, lng: 144.9437 },
}

const availabilityPayload = {
  data: [
    {
      alias: 'lerderderg-gorge-campground',
      OperatorName: 'Lerderderg Gorge Campground',
      isBookable: true,
      isBookableAndAvailable: true,
    },
    {
      alias: 'candlebark-campground',
      OperatorName: 'Candlebark Campground',
      isBookable: true,
      isBookableAndAvailable: false,
    },
  ],
}

// Local calendar date, as Open-Meteo returns with timezone=Australia/Melbourne.
const localDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// The app's default trip starts next Friday.
const nextFridayKey = () => {
  const d = new Date()
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7))
  return localDateKey(d)
}

// Rain falls only on the trip's first day, so the app must look up exactly that day.
const buildWeatherPayload = (rainy: boolean) => {
  const time = Array.from({ length: 20 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i - 3)
    return localDateKey(d)
  })
  const rainsOn = (day: string) => rainy && day === nextFridayKey()
  return {
    daily: {
      time,
      temperature_2m_max: time.map(() => 24),
      temperature_2m_min: time.map(() => 11),
      precipitation_probability_max: time.map((day) => (rainsOn(day) ? 80 : 5)),
      precipitation_sum: time.map((day) => (rainsOn(day) ? 12 : 0)),
    },
  }
}

const jsonResponse = (body: unknown) => ({ ok: true, json: async () => body })

// Sites render before drive times, weather and availability arrive, and are
// only hidden once each of those loads. Wait until all three have applied.
const waitForFiltersToSettle = () =>
  waitFor(() => {
    expect(screen.getByText('Lerderderg Gorge Campground')).toBeInTheDocument()
    expect(screen.getByText('Available to book')).toBeInTheDocument()
    expect(screen.queryByText('Mildura Riverside Campground')).toBeNull()
    expect(screen.queryByText('Wye River Campground')).toBeNull()
    expect(screen.queryByText('Candlebark Campground')).toBeNull()
  })

const sentenceChip = (name: RegExp) =>
  screen.getAllByRole('button', { name })[0]

const pill = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}$`, 'i') })

describe('CAMPCASTER list view', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = input.toString()
        if (url.endsWith('/data/sites.json')) return jsonResponse(sampleSites)
        if (url.endsWith('/data/lga_centroids.json')) return jsonResponse({})
        if (url.endsWith('/data/vic_postcode_centroids.json')) {
          return jsonResponse(postcodeCentroids)
        }
        if (url.includes('bookeasy') || url.includes('bookings.parks.vic.gov.au')) {
          return jsonResponse(availabilityPayload)
        }
        if (url.startsWith('https://api.open-meteo.com/')) {
          const latitude = new URL(url).searchParams.get('latitude') ?? ''
          return jsonResponse(buildWeatherPayload(latitude.startsWith('-38.6')))
        }
        if (url.includes('emergency.vic.gov.au')) {
          return jsonResponse({ features: [] })
        }
        return { ok: false, json: async () => ({}) }
      }),
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    localStorage.clear()
  })

  it('shows only sites that match the default filters', async () => {
    render(<App />)

    await waitForFiltersToSettle()
    expect(screen.queryByText('Basic Bush Camp')).toBeNull()
  })

  it('shows availability for the selected date and counts hidden booked-out sites', async () => {
    render(<App />)

    expect(await screen.findByText('Available to book')).toBeInTheDocument()
    expect(
      screen.getAllByText(/1 booked out/i).length,
    ).toBeGreaterThan(0)
  })

  it('includes sites without fire pits once that filter is turned off', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Lerderderg Gorge Campground')

    await user.click(sentenceChip(/toilets and fire pits/i))
    await user.click(pill('fire pits'))

    expect(await screen.findByText('Basic Bush Camp')).toBeInTheDocument()
  })

  it('includes distant sites when the max drive time is raised', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Lerderderg Gorge Campground')

    await user.click(sentenceChip(/^3 hours$/i))
    await user.click(pill('10 hours'))

    expect(
      await screen.findByText('Mildura Riverside Campground'),
    ).toBeInTheDocument()
  })

  it('includes rainy sites once rain is no longer avoided', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitForFiltersToSettle()

    await user.click(sentenceChip(/hot.*rainy/i))
    await user.click(pill('rainy'))

    expect(await screen.findByText('Wye River Campground')).toBeInTheDocument()
  })

  it('falls back to estimates for sites the route proxy returns no time for', async () => {
    vi.stubEnv('VITE_ROUTE_PROXY_URL', 'https://route-proxy.test/')
    const baseFetch = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
        input.toString().startsWith('https://route-proxy.test/')
          ? jsonResponse({ durations: {} })
          : baseFetch(input, init),
      ),
    )
    localStorage.setItem(`driveTimes:3000:${sampleSites.length}`, '{}')

    render(<App />)

    await waitForFiltersToSettle()
  })

  it('renders the map view with the filtered sites', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Lerderderg Gorge Campground')

    await user.click(screen.getByRole('button', { name: 'Map view' }))

    const map = await screen.findByRole('img', { name: 'Campcaster map view' })
    expect(within(map.parentElement ?? map).getByText(/Map view/i)).toBeInTheDocument()
  })
})

describe('CAMPCASTER dataset', () => {
  it('includes facility flags for filters', () => {
    const filePath = path.resolve(__dirname, '../public/data/sites.json')
    const sites = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Array<{
      facilities?: { dogFriendly?: boolean | null; toilets?: boolean | null }
    }>

    const dogFriendlyCount = sites.filter(
      (site) => site.facilities?.dogFriendly === true,
    ).length
    const toiletsCount = sites.filter(
      (site) => site.facilities?.toilets === true,
    ).length

    expect(dogFriendlyCount).toBeGreaterThan(0)
    expect(toiletsCount).toBeGreaterThan(0)
  })
})
