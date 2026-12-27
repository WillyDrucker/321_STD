# Put a project on the code page

**Purpose:** The first time `/321-StartWatcher` runs in a project. It ends with the project's own doc, which every later run starts from.

1. Read `~/.321/code-page.json`: the folder with the scripts, the page's address, and any channel or label chosen by hand. If the file is missing, ask for the first two and write it.
2. Unless one was chosen, the channel is the folder's name in lower case, with hyphens for anything else and 24 characters at most. The label is the folder's name as it is. If that would name an employer, a machine or a person, ask for another. Each project has one channel.
3. Show the user the channel, the label and the address, and wait for a yes.
4. Write `AIDOCS/ENV/<PROJECT>_ENV_CODE.md`: the address, the channel, each script's full command, and this project's transcript folder. If a file with that name already holds something else, leave it and ask.
5. Run the register command, which puts the channel on the page. It's needed once, and again only when the watch command says the channel is missing.
