# Setting up Telly: instructions for an AI agent

You are setting up Telly on this person's computer. It is a party game: a TV shows the board and phones are the controllers. They may not be technical, so do the steps yourself and keep explanations short. Ask before you install anything.

## Steps

1. Run `node --version`. Telly needs Node 24 or newer. If it is missing or older, install the LTS version from https://nodejs.org, or with the package manager they already use.
2. Get the code, unless you are already in the Telly folder. Put it somewhere they can find again:
   - with Git: `git clone https://github.com/jramini12/Telly.git`
   - without Git: download and unzip https://github.com/jramini12/Telly/archive/refs/heads/main.zip
3. In the Telly folder, run `node setup.mjs --no-start`. It installs the packages and builds the game, which can take a few minutes. It needs no accounts, keys or `.env` file.
4. Start the game with `node setup.mjs`. It keeps running until stopped, so use a background process or a terminal window that stays open.
5. It prints a `TV:` address and a `Phones:` address. Check that the TV address loads.

## Then tell them

- Open the TV address on this computer, connect it to the TV and make the browser full screen.
- Phones must be on the same Wi-Fi. Scan the code on the TV to join.
- The computer must stay on and awake. Stopping the game or restarting the computer ends any game in progress.
- To play another day: run `node setup.mjs` in the Telly folder.

## If something goes wrong

- **Phones can't connect:** allow Node through the computer's firewall on private networks (ask first), and check the phones aren't on a guest network or mobile data. Never turn the firewall off.
- **The `Phones:` address says `localhost`, or is a VPN address:** connect to the Wi-Fi, turn off the VPN and start it again.
- **The port is in use:** choose another with the `PORT` environment variable, for example 3001.
- **The build fails:** run `node setup.mjs --rebuild` and read the first error.
- **Logo Quiz, Guess the Song or Guess the Show don't work:** those need internet.

To update: get the latest code, then run `node setup.mjs --rebuild`.
