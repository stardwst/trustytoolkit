# Password Generator

Makes a random password or passphrase, in the browser, at `/password-generator`.

## Problem

A new account needs a password that nobody can guess, and people are bad at making one up. Many sites
that make one don't say where it comes from, whether they keep it, or how strong it is.

## Behavior

### Making One

- A password is there when the page opens. **New password** makes another, and so does each change to
  the settings.
- It comes from the device's own source of randomness for cryptography. Every password that the settings
  allow is equally likely.
- **Password** has 20 characters at first, and 4 to 128 as people choose. They pick from lowercase and
  uppercase letters, digits and symbols, and at least one of each picked kind is in it, as many sites
  ask for that.
- **Leave out look-alikes** takes out I, l, 1, O and 0, for a password that is read and typed by hand.
- **Passphrase** has 6 words at first, and 3 to 20 as people choose, from a list of 7,776 English words that
  comes with the page. A hyphen, a period or a space goes between them. Words can start with a capital, and
  one of them can end with a digit, as some sites ask for both.
- A length that isn't a whole number in the range is turned down with the reason, as are settings without
  any kind of character. There is no password then.

### Using It

- **Copy** puts it on the clipboard, and the page says so. Nothing gets there otherwise. If the browser
  doesn't allow it, the password is selected and the page says to copy it by hand.
- The strength is shown in bits, for how it was made and not for how it looks, with what that is enough for.

### Privacy

- The password never leaves the device, and what the page asks the server for is the same for every
  setting. Nothing is saved: reloading or leaving the page forgets it. Somebody
  who comes back finds a new password and the usual settings.

## Limits

- The strength holds only for what the page made. How much weaker a password gets when somebody changes
  it, nobody can tell. Pressing **New password** until one pleases costs little: at most 4 bits for 16
  tries, and one more each time their number doubles.
- A strong password doesn't help against a fake site that asks for it, or if it is used twice.
- A copied password stays on the clipboard until something else is copied. Some systems keep a history of
  it or share it between devices. The page says so after copying.
- Some sites don't take some of the symbols. Those here, `! # $ % & * + - = ? @ ^ _`, are allowed by most.
- Rules such as "no two of the same in a row" aren't followed. **New password** mostly helps.
- The words are English in every language of the page, as each list has to be made with care.

## Out of Scope

- **Saving passwords.** A password manager does that, and has to be trusted with much more.
- **Checking a password that people have.** They shouldn't type it into a web page.
- **Many passwords at once, PINs and user names.** Those are different jobs.
- **Making one up from a name or a master password.** It would be weaker, and can't be changed after a leak.
