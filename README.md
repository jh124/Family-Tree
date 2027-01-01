# Harper & Foster

An interactive family archive hosted on [GitHub Pages](https://jh124.github.io/Family-Tree/). Open a profile, follow either branch, or press / to search. Share produces a QR code and a link. A visitor needs the password on their first visit.

## Browser access

The site uses Web Crypto to decrypt the tree locally. The password never goes to a server. IndexedDB saves a non-exportable decryption key for future visits in the same browser profile. Anyone using that browser profile can view the tree. Use the lock button to forget the browser and close the tree in other open tabs. Clearing site data also removes access. Private browsing or storage restrictions can prevent it from persisting.

The static site and encrypted files are publicly downloadable. A short password can be guessed offline. Use a strong, unique passphrase for confidential information. Other pages on the same origin can access the same browser storage, so keep all projects on that origin trustworthy. Anyone who has seen the unlocked data can copy it. Changing the password does not revoke copies of older versions.

## Research updates

Run the following from the repository root using Python 3.10+ with the cryptography package and Node.js. No build service or server secret is required. Use a clean local checkout and keep the original GEDCOM files and family report outside the repository.

1. Run `python3 tools/archive.py unpack` and enter the password at the local prompt. The ignored private directory holds the working data, story text, and research exporter. Never commit it or serve it from a public server.
2. To refresh the genealogy, run `python3 private/tools/build.py ../inputs/Harper-Foster-Tree.ged ../inputs/Harper-Foster-Supported-Tree.ged`. This rewrites private/records.json. Keep person IDs stable so shared links work. The complete and supported trees supply the links and evidence grades. The exporter omits personal dates on the recent profiles marked private.
3. Review living relatives, notes, source links, and any changes to private/stories.json. The map coordinates are in views.js. Source code mappings are in sources.js. Check the research date in app.js.
4. Run `node tools/check.cjs` and then `python3 tools/archive.py pack`. This preserves remembered browsers and creates fresh initialization vectors. Check both family.js and tools/research.enc into the same commit. Check the staged files for plaintext before pushing.
5. Test the password screen, returning browser, lock button, profile links and all six views. Verify the Pages build.

To change the password, run `python3 tools/archive.py rotate` on the most recent encrypted files. It prompts for the current and new passwords, generates a new salt and re-encrypts both files. If encrypted family papers are present, rotation also rewraps their index. Publish `assets/papers/index.enc` with both rotated files. Browsers will need the new password after loading the updated archive.

## Family papers

Use `python3 -B tools/papers.py /path/to/originals` in a private staging copy with no existing `assets/papers` directory. Keep originals outside the site. The tool reads the numbered JPEG references in the encrypted citations. It encrypts only referenced pages, with a random key and a unique authenticated file per photo. The encrypted index wraps that key, the private photo numbers, the citation titles and the file mapping. Ordinary tree updates preserve the index. If photo citations change, build a replacement set and test it before publishing. An outdated title or a missing page produces a visible error.

A visitor with archive access can copy the photos. Before publishing a new set, review the originals for sensitive details and get authorization to give every unlocked visitor the same access. Use a strong unique archive password before first publication of sensitive pages. Never put originals, a plaintext mapping, or passwords in public history. Rotating the password cannot revoke older copies.

## Credits

- [Hudson River Scene](https://www.metmuseum.org/art/collection/search/11310), John Frederick Kensett. The Metropolitan Museum of Art, Open Access, public domain. Resized for the tree background.
- [Natural Earth](https://www.naturalearthdata.com/), public domain. Country and US state boundaries at 1:110m, converted to SVG paths in coasts.js. Regional pins are approximate.
- [Lucide](https://lucide.dev/) icons, DM Sans and Lora. Licenses accompany the assets.
- [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 by Kazuhiko Arase. See [MIT license](assets/qrcode-license.txt).
