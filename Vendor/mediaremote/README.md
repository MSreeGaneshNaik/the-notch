# mediaremote-adapter

Lets The Notch read and control what the Mac is playing. Since macOS 15.4 only Apple's own processes may, so `/usr/bin/perl` loads this small framework.

Unmodified files from https://github.com/ungive/mediaremote-adapter, commit `9e9dcbe4f05e322a35e818c256b3e960c3a74f28` (BSD 3-Clause, see `LICENSE`). Left out: shuffle, repeat, speed, CMake and developer files. Ours: `build.sh` and this page.

`./build.sh <output folder>` leaves `mediaremote-adapter.pl`, `MediaRemoteAdapter.framework`, `MediaRemoteAdapterTestClient` and `LICENSE` there. It needs only the Command Line Tools.
