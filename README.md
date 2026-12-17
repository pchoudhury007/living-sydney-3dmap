# Living Sydney

**Living Sydney** is a live 3D miniature of Sydney and Parramatta that runs on real, public data. Ferries cross Sydney Harbour, trains and buses move along their routes, planes fly overhead, and live traffic alerts, power outages, weather, and city activity appear right on the map as they happen.

It is running **live right now** at [living-sydney](https://living-sydney-459895990600.australia-southeast1.run.app/#-4133,7323,5496,34,18), and the code is on GitHub at [pchoudhury007/living-sydney-3dmap](https://github.com/pchoudhury007/living-sydney-3dmap). *(Because it scales to zero to keep cloud costs low, the first load after an idle gap can take a few seconds to wake up.)*

![Sydney Harbour Night Overview](assets/sydney-harbour-night.jpg)

---

## The Idea Behind It

In early December, Philip Anderson shared **Living Boston**—a 3D miniature of Boston powered by the city's live open data feeds, built with Three.js, Node.js, SQLite, and Server-Sent Events, and released under the MIT license on GitHub.

What stood out to me was not just the 3D look, but the idea itself: **public data shown as the actual place you live, rather than buried inside spreadsheets and separate status dashboards.**

I live and work in Western Sydney, between Parramatta and the CBD. Reading *Living Boston* (and seeing how *Living Kerry* brought the same idea to Ireland) made me want to test whether the exact same open-source framework could capture Sydney Harbour, Barangaroo, the Sydney Harbour Bridge, and Parramatta—using Australian open data.

![Sydney Harbour Bridge in Motion](assets/sydney-harbour-bridge.gif)

---

## Bringing It to Sydney and Parramatta

I forked the upstream repository into `pchoudhury007/living-sydney-3dmap` while keeping the MIT license and original credits intact. Most of the 3D engine and shader architecture comes straight from Philip's work.

From there, I adapted the map bounds, camera presets, and landmarks to cover **Greater Sydney out to Parramatta**—so you can orbit around Circular Quay and Barangaroo, cross over the Harbour Bridge, or jump straight out to Parramatta Park, Riverside Theatres, and Parramatta Station.

![Parramatta 3D Night View](assets/parramatta-night.jpg)

<video src="assets/parramatta-station.webm" controls muted loop width="100%"></video>

---

## All Open Data Sources Used

Every layer on the map pulls from **publicly available NSW, Australian, and global open data sources**. There are no paid map APIs or proprietary feeds behind the core layers.

![Sydney Daytime View and Data Sources](assets/sydney-day-sources.jpg)

### Transport & Roads
* **TfNSW Live Transit (GTFS-Realtime):** Ferries (including F3), Parramatta Light Rail, trains, and buses
* **TfNSW Service Alerts & Notices:** Delays, trackwork, and route changes inside the City activity feed
* **Live Traffic NSW:** Traffic cameras, hazards and incidents, VMS signs, roadworks, and floods
* **Carparks & EV Charging:** Public carpark occupancy and public EV charging stations across Sydney and Parramatta

### Harbour, Skies & Space
* **Open Waters AIS:** Live vessel and ship positions
* **Live Aircraft Positions:** Real-time ADS-B flight tracking (`adsb.fi`, with `adsb.lol` fallback)
* **Sydney Harbour & Parramatta River Water Levels:** Tide and river level observations
* **Maritime NSW:** Boat ramps and public moorings
* **Satellites & Space:** Overhead satellite passes (ISS, Tiangong, Hubble), moon phases, planets, meteor showers, and asteroid close approaches

### Weather, Water & Environment
* **Current Weather & METAR:** Live conditions at the city's centre
* **NSW Beachwatch:** Water quality monitoring
* **NSW Air Quality:** PM2.5 air quality readings
* **NSW RFS:** Major bushfire and emergency incidents
* **WaterNSW & Earthquakes:** Water observations and seismic alerts

### Energy, Utilities & Local Context
* **Endeavour Energy:** Live power outages and network assets
* **Geoscience Australia (Static Overlays):** Greater Sydney petrol stations and power transmission lines
* **ABC News & Local Landmarks:** News updates plus Parramatta civic, heritage, and riverfront landmarks

---

## Running It Live on Google Cloud (With a $2 AUD Budget)

The app runs live on **Google Cloud Run** in `australia-southeast1` (Sydney) at 1 vCPU and 1 GiB of memory, configured with **scale-to-zero** (`--min-instances 0`, `--max-instances 1`) and request-based CPU throttling (`--cpu-throttling`).

```bash
gcloud run services update living-sydney \
  --region australia-southeast1 \
  --cpu-throttling \
  --min-instances 0 \
  --max-instances 1
