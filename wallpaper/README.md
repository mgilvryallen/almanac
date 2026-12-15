# Lock screen wallpaper

`index.html?wall` paints the Rogue Valley as an iPhone lock screen picture: bare sky at the top for the
phone's clock, the moon, planets and the sun's road below it, and the solstice seal, the microseason and
today's sunrise and sunset low down.

`.github/workflows/wallpaper.yml` runs every three hours (and whenever `index.html` changes), paints the
next 24 hours with `render.mjs`, and replaces the `wallpaper` branch with them. Each picture is named for
its hour on the valley's clock and shows the sky at half past:

    https://raw.githubusercontent.com/mgilvryallen/almanac/wallpaper/h07.jpg   (7 am)
    https://raw.githubusercontent.com/mgilvryallen/almanac/wallpaper/now.jpg   (the hour of the last run)

Pictures are 1290 x 2796, the largest iPhone screen; smaller iPhones have the same shape.

## On the iPhone (Shortcuts)

Make the lock screen a Photos wallpaper first (press and hold the lock screen, **+**, **Photos**, any picture).

The shortcut, named "Almanac wallpaper":

1. **Format Date**: Current Date, Date Format **Custom**, Format String `HH`.
2. **Text**: `https://raw.githubusercontent.com/mgilvryallen/almanac/wallpaper/h` + Formatted Date + `.jpg`
3. **Get Contents of URL**: the Text.
4. **Set Wallpaper Photo**: Contents of URL, wallpaper **Current**, **Lock Screen** only, **Show Preview** off, **Crop to Subject** off.

Run it once by hand and allow it. Then in **Automation**: **+**, **Time of Day**, pick an hour, **Daily**,
**Run Immediately**, **Notify When Run** off, then choose the shortcut. iOS repeats a time automation
only daily, so make one for each hour you want.

To see the lock screen picture in a browser: `https://mgilvryallen.github.io/almanac/?wall` (add
`&t=2026-12-21T16:30` for another moment).
