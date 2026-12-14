# Almanac

A quiet almanac for the Rogue Valley, painted in ink: tonight's moon and planets, the light left in the day, and the days to the solstice, over Mount McLoughlin and the Table Rocks.

**Use it:** https://mgilvryallen.github.io/almanac/

- **The moon** in its phase tonight, with how much of it is lit.
- **The sun's road** across today: the part it's walked in ink, the part still to come dotted, and the sun itself as a red seal. The big number underneath is the light left (or the time until sunrise, or when it set), with how much longer or shorter the day is than yesterday.
- **Days to the solstice** in the red stamp in the corner.
- **Microseason:** under the stamp, which of Japan's 72 five-day seasons (the shichijūni kō) it is, in a plain English translation of the names Japan's National Astronomical Observatory lists.
- **Planets:** after dark, each bright planet is a small point of painted light, like a tiny moon, where it is in the sky (east on the left, west on the right, higher up the higher it is), with a faint trail fading out behind it to show which way it's moving and its name beside it.
- **Frost and rain:** tonight's low, whether frost is likely, and the rain since October 1, from Open-Meteo's free weather models. This is the one part that needs a connection; the last reading stays on the phone.
- **In season:** three things happening in the Rogue Valley right now (wildflowers, birds, the river, the garden, meteor showers). A different three each day, from a list for each half of the month.
- **Other bioregions:** the land is put together from parts (far, middle and near layers of volcanoes, jagged ranges, mesas, buttes, a sandstone arch, sea stacks, a city skyline, fog banks, rivers, bays and the Sound, with firs, ponderosa pines, redwoods, oaks, madrones, aspens, cottonwoods, sycamores, sage, chaparral, saguaros, palms or sawgrass marked on them), picked for the bioregion of the place you choose. There are landscapes, in-season lists and migrations for 22 bioregions:
  - **Pacific Northwest:** the Rogue Valley, the Illinois Valley (Cave Junction), Portland and the lower Willamette, the Oregon high desert (Bend), the coast, the Puget Sound lowlands (Seattle, Tacoma), the islands of the Salish Sea (Vashon, Whidbey, Orcas, San Juan, Lopez) and the Olympic rain shadow (Port Townsend, Sequim).
  - **California:** west Sonoma County (Sebastopol), the Bay Area, the Sierra foothills (Nevada City, Grass Valley), the Eastern Sierra (Bishop) and the Santa Monica Mountains (Topanga).
  - **Southwest and mountains:** the Sonoran Desert (Tucson), Utah's canyon country (Moab), the Wasatch Front (Salt Lake City), the Colorado Rockies (Estes Park).
  - **East:** New York City, the Hudson Valley, the Connecticut River valley and the Berkshires (Northampton, Pittsfield), the southern Appalachians (Asheville) and the Everglades.

  Outside the Rogue Valley the lists are best guesses from field guides and seasonal calendars, one a month. Anywhere else gets plain rolling hills.
- **The land:** for every place it knows, the main screen names the town, its bioregion and a Native name for the place where there's a well-sourced one (or whose land it is). The details open with the bioregion, Native names with their language and meaning, the peoples who lived there and the nations with ties there today, noting where a name is uncertain or where groups disagree. Elsewhere it points to [Native Land Digital](https://native-land.ca).
- **Day and night:** the paper darkens with the real sky, so it's dim after dark.
- **Tap anywhere** for the details: first and last light, sunrise and sunset, moonrise and moonset, the next quarter, full and new moons, each planet's evening (when it's up, where, and when it's highest), the wheel of the year with the solstices, equinoxes and the halfway days between them, the microseason in Japanese with its dates and the next one, tonight's low and the rain so far, what's on the move (birds, salmon and steelhead runs, monarchs, deer and elk arriving, passing through or leaving, with the next few coming up), and the whole in-season list.
- **Any place:** it works out the sky for the Rogue Valley by default. In the details, search for a town (add its state or country after a comma to narrow it, like `Ashland, OR`) to see its moon, light, planets and weather, with times on that town's own clock, or tap **Use my location** for wherever you are. The main screen names the place, its bioregion and whose land it is above the in-season list. Under **Other landscapes** there's a button to try each bioregion, grouped by part of the country, with the featured ones marked.

Everything but the weather and the town search is worked out on the phone (planets from JPL's approximate orbital elements), so it works offline and needs no account.

## Put it on your phone

- **iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Install app** (or **Add to Home screen**).

## Make your own copy

Click **Use this template** on GitHub, then **Settings → Pages**, source `main`. The Rogue Valley's in-season list is `SEASON` in `index.html`: one line per thing, 24 half-months. The other places are in `REGIONS`, whose land and names are in `LAND`, (each with a test for which places belong, a town to try, and its lists) and their landscapes in `SCENES`. Change `VALLEY` (and its time zone) for your own default place. To see it at another moment, add `?t=2027-06-21T20:00` to the address.

## Sources for the land and names

Native names, peoples and nations come from the nations' own sites where I could find them, then from public land agencies, city and university land acknowledgments and museums. Each place's sources are also named in the app. Spellings follow each source. Territories overlapped and changed, and nations name them in their own ways, so treat this as a start; [Native Land Digital](https://native-land.ca) is a good next step.

- **Rogue and Illinois valleys:** BLM (Table Rocks; the Illinois River), National Park Service (Oregon Caves), Jackson County Library land acknowledgment.
- **Sebastopol:** City of Sebastopol resolution 6703.
- **Bay Area:** Visit Berkeley (Huichin), Association of Ramaytush Ohlone (Yelamu).
- **Portland:** Port of Portland, Oregon History Project, University of Oregon Portland land acknowledgment.
- **Eastern Sierra:** Bishop Paiute Tribe; Claremont Colleges, Western Water (Payahüünadü).
- **Cannon Beach:** National Park Service (Lewis and Clark), Oregon Encyclopedia.
- **Estes Park:** Visit Estes Park (Arapaho names), Rocky Mountain National Park.
- **Tucson:** University of Arizona, Pima County Public Library, Saxton's O'odham dictionary via Wikipedia.
- **Everglades:** National Park Service.
- **Asheville:** UNC Asheville resolution, with the Eastern Band of Cherokee Indians.
- **Bend:** City of Bend land acknowledgment.
- **Seattle and Tacoma:** Waterfront Seattle (Dzidzilalich), Puyallup Tribal Language Program (təqʷubəʔ), Lushootseed Dictionary via Wikipedia, The Mountaineers.
- **Islands:** a Vashon Island history (sxʷəbabš), City of Oak Harbor (Whidbey), HistoryLink (San Juans), The Mountaineers (Mount Baker's names).
- **Port Townsend and Sequim:** a Klallam language word list.
- **Nevada City:** Nevada City Rancheria Nisenan Tribe.
- **Topanga:** William Bright (1998) and John Johnson, via Wikipedia.
- **Moab:** Moab Museum, Bears Ears Inter-Tribal Coalition, Wikipedia.
- **Salt Lake:** Tracy Aviary (Newe Taikwa), University of Utah.
- **New York:** the Whitney Museum's land acknowledgment.
- **Hudson Valley:** Stockbridge-Munsee Community (mohican.com), Riverkeeper.
- **Connecticut River valley:** Historic Northampton, Stockbridge-Munsee Community.

Made by [M'Gilvry Allen](https://mgilvryallen.com).
