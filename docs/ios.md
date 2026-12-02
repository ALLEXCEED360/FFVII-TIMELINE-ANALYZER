# The iOS app

The site, packed into an iPhone and iPad app with [Capacitor](https://capacitorjs.com) (`apps/ios`), the
same way as [the Android app](android.md): the same build as the website, soundtrack included, reading
the same API, so the story data stays current without a new build; a change to the pages or the look
needs a new one.

| Part                     | Where                                                                     |
| ------------------------ | ------------------------------------------------------------------------- |
| Capacitor settings       | [`apps/ios/capacitor.config.ts`](../apps/ios/capacitor.config.ts)         |
| Builds the site for it   | [`apps/ios/scripts/build-web.ts`](../apps/ios/scripts/build-web.ts)       |
| The Xcode project        | [`apps/ios/ios/App`](../apps/ios/ios/App) (generated once, then kept)     |
| Back swipe, music pause  | [`apps/web/src/native/app.ts`](../apps/web/src/native/app.ts), in the app |
| The back swipe's gesture | [`apps/web/src/native/edgeSwipe.ts`](../apps/web/src/native/edgeSwipe.ts) |
| Signing                  | [`apps/ios/ios/signing.xcconfig`](../apps/ios/ios/signing.xcconfig)       |

The Capacitor parts come in through Swift Package Manager (`ios/App/CapApp-SPM`, written by
`cap sync`), so there's no CocoaPods.

The app icon (`Assets.xcassets/AppIcon.appiconset`) and the opening screen's picture
(`Splash.imageset`, on night blue in `LaunchScreen.storyboard`) are the Android app's Meteor,
`apps/android/icon/meteor.jpg`, made by `python apps/ios/scripts/make_icon.py` (needs Pillow;
`apps/ios/icon/app-icon.png` shows the result). iOS rounds the corners itself and shows the rest, so
the picture is cropped in closer around the Meteor than Android's round icon allows.

Inside the app:

- **Back:** iOS has no back button, so a swipe in from the left edge of the screen does what Android's
  does: it closes search or the menu (or a lifted command, or a moment's sheet), then goes back a page,
  then home. A round arrow follows the finger out from the edge and lights up Mako green once letting
  go would go back; a finger that heads up or down first just scrolls.
- **Music** rests while the app is out of sight and picks up again on return, if it was playing.
- **Safe areas:** the page draws under the status bar and the home indicator and keeps clear of them by
  iOS's safe areas (`env(safe-area-inset-*)`, turned on with `viewport-fit=cover` only in the app),
  with a night-dark strip under each, as on Android. The clock and icons are light. What floats over
  the page (search, the now-playing card, Back once it floats) keeps clear of them too.
- **Keyboard:** the keyboard shrinks the page to the space above it, as on Android
  ([`@capacitor/keyboard`](https://capacitorjs.com/docs/apis/keyboard), `resize: "native"`), so
  search's list stays above the keys; iOS's ‹ › Done bar over the keys is left out.
- Holding a link doesn't pop up iOS's link preview, so holding a command lifts it out as on Android.

## Building on this Mac

Needs Xcode (from the App Store), opened once so it installs the iOS platform and its Simulator,
Node 24 and pnpm.

```bash
pnpm --filter @ffvii/ios sync
```

builds the site and copies it into the Xcode project. Then `pnpm --filter @ffvii/ios open` opens it in
Xcode: pick an iPhone Simulator and press Run. From the terminal instead:

```bash
xcodebuild -project apps/ios/ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath apps/ios/ios/DerivedData build
```

makes `apps/ios/ios/DerivedData/Build/Products/Debug-iphonesimulator/App.app`, which
`xcrun simctl install booted <that path>` puts on a running Simulator.

## On a real iPhone

Apple only lets an iPhone run apps it has signed. With a free Apple ID the app runs on your own
iPhone for seven days at a time; handing it to other people (TestFlight, the App Store) needs the
Apple Developer Program.

Which Apple ID signs the app (its team) belongs to whoever builds it, so it isn't in the
repository. The project's signing settings come from `apps/ios/ios/signing.xcconfig`, which reads
this Mac's own `apps/ios/ios/signing.local.xcconfig` if there is one (git-ignored):

```
DEVELOPMENT_TEAM = ABCDE12345
PRODUCT_BUNDLE_IDENTIFIER = io.github.allexceed360.ffviitimeline.yourname
```

The team is the ten-character ID of your Apple ID's Personal Team. To find it, add the Apple ID
under Xcode's **Settings → Accounts**, pick its team once under the App target's **Signing &
Capabilities**, copy the `DEVELOPMENT_TEAM = …` line Xcode writes into `project.pbxproj` into this
file, and discard the change to `project.pbxproj`. A free Apple ID also needs a bundle
identifier no one else has registered, hence the second line. Set both here rather than in Xcode's
Signing tab, which would write them into the shared project.

Then, with the iPhone plugged in and Developer Mode on (**Settings → Privacy & Security**, there once
Xcode has tried to run an app on it), pick the iPhone in Xcode and press Run. The first time, trust
your Apple ID on the iPhone under **Settings → General → VPN & Device Management**. Seven days on,
Run again renews it.
