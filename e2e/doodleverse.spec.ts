import { expect, test } from '@playwright/test';

test.describe('DoodleVerse End-to-End Multiplayer & Responsiveness', () => {
  test('supports private room password rejection, multi-client lobby sync, live canvas sync, word privacy, guessing, scoring, and mobile layout', async ({
    browser,
  }) => {
    const contextHost = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextGuest = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const hostPage = await contextHost.newPage();
    const guestPage = await contextGuest.newPage();

    // 1. Landing page verification
    await hostPage.goto('/');
    await expect(hostPage.getByText('Your imagination.')).toBeVisible();
    await expect(hostPage.getByRole('button', { name: 'Create Room' })).toBeVisible();

    // 2. Host creates a password-protected private room
    await hostPage.getByRole('button', { name: 'Create Room' }).click();
    await hostPage.getByLabel('Room Name').fill('Playwright Studio');
    await hostPage.getByLabel('Host Player Name').fill('HostArtist');
    await hostPage.getByLabel('Room Password (Optional)').fill('paint123');
    await hostPage.getByLabel('Rounds').selectOption('1');
    await hostPage.getByRole('button', { name: /Create Room & Open Lobby/i }).click();

    await hostPage.waitForURL(/\/room\/[A-Z0-9]+/);
    const roomCode = hostPage.url().split('/room/')[1]!;
    await expect(hostPage.getByText('Playwright Studio')).toBeVisible();
    await expect(hostPage.getByRole('main').getByText('HostArtist')).toBeVisible();

    // 3. Guest attempts wrong password, gets rejected, then joins with correct password
    await guestPage.goto(`/join/${roomCode}`);
    await guestPage.getByLabel('Your Nickname').fill('GuestGuesser');
    await guestPage.getByLabel('Room Password').fill('wrongpass');
    await guestPage.getByRole('button', { name: 'Join Room' }).click();
    await expect(guestPage.getByText(/Incorrect room password/i).first()).toBeVisible();

    await guestPage.getByLabel('Room Password').fill('paint123');
    await guestPage.getByRole('button', { name: 'Join Room' }).click();
    await guestPage.waitForURL(new RegExp(`/room/${roomCode}`));

    // 4. Live lobby synchronization across both clients
    await expect(hostPage.getByRole('main').getByText('GuestGuesser')).toBeVisible();
    await expect(guestPage.getByRole('main').getByText('HostArtist')).toBeVisible();

    // Guest readies up; Host starts the game
    await guestPage.getByRole('button', { name: 'Ready Up' }).click();
    await expect(hostPage.getByText('Ready', { exact: true })).toBeVisible();
    await hostPage.getByRole('button', { name: 'Start Game' }).click();

    // 5. Word selection & word privacy
    const firstWordBtn = hostPage.locator('[data-testid^="word-choice-"]').first();
    await expect(firstWordBtn).toBeVisible({ timeout: 10_000 });
    const chosenWord = (await firstWordBtn.textContent())!.trim();

    // Guest must NOT see the word choices or secret word
    await expect(guestPage.getByRole('heading', { name: /is choosing a word/i })).toBeVisible();
    await firstWordBtn.click();

    await expect(hostPage.getByTestId('drawer-secret-word')).toHaveText(chosenWord);
    await expect(hostPage.getByTestId('drawer-hint-preview')).toBeVisible();
    await expect(hostPage.getByTestId('give-hint-btn')).toBeVisible();
    await expect(guestPage.getByTestId('word-hint')).toBeVisible();
    const guestPageText = await guestPage.locator('body').textContent();
    expect(guestPageText?.toLowerCase()).not.toContain(chosenWord.toLowerCase());

    // Drawer gives a manual hint letter and guesser sees an updated hint
    const hintBefore = (await guestPage.getByTestId('word-hint').textContent())!;
    await hostPage.getByTestId('give-hint-btn').click();
    await expect(guestPage.getByTestId('word-hint')).not.toHaveText(hintBefore);

    // 6. Real HTML5 Canvas drawing synchronization from Host to Guest
    const hostCanvas = hostPage.getByTestId('drawing-canvas');
    const guestCanvas = guestPage.getByTestId('drawing-canvas');
    const guestBeforePng = await guestCanvas.screenshot();

    const box = (await hostCanvas.boundingBox())!;
    await hostPage.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.35);
    await hostPage.mouse.down();
    await hostPage.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.65, { steps: 12 });
    await hostPage.mouse.up();

    // Wait briefly for stroke broadcast & canvas render on guest
    await guestPage.waitForTimeout(350);
    const guestAfterPng = await guestCanvas.screenshot();
    expect(Buffer.compare(guestBeforePng, guestAfterPng)).not.toBe(0);

    // Verify guest cannot draw (no drawing toolbar visible for non-drawer)
    await expect(guestPage.getByTestId('drawing-toolbar')).toHaveCount(0);

    // 7. Guesser submits correct word -> points awarded & round summary shown
    await guestPage.getByTestId('guess-input').fill(chosenWord);
    await guestPage.getByRole('button', { name: 'Send message' }).click();

    await expect(guestPage.getByTestId('chat-feed').getByText(/GuestGuesser guessed the word!/i)).toBeVisible();
    await expect(guestPage.getByText(/ROUND COMPLETE/i)).toBeVisible();
    await expect(hostPage.getByTestId('chat-feed').getByText('+100')).toBeVisible();

    // 8. Mobile responsiveness check (390x844 viewport, zero horizontal overflow)
    await guestPage.setViewportSize({ width: 390, height: 844 });
    const overflow = await guestPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    await contextHost.close();
    await contextGuest.close();
  });

  test('regression: two players connect via random matchmaking, reconnect on refresh, complete all turns, and reach Final Podium', async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();

    // Player 1 uses Quick Matchmaking ("Play With Random Players")
    await p1.goto('/');
    await p1.getByRole('button', { name: /Play With Random Players/i }).click();
    await p1.getByLabel('Your Nickname').fill('MatchPlayer1');
    await p1.getByRole('button', { name: 'Find Match' }).click();
    await p1.waitForURL(/\/room\/[A-Z0-9]+/);
    const matchedCode = p1.url().split('/room/')[1]!;

    // Player 2 uses Quick Matchmaking and connects to the same room
    await p2.goto('/');
    await p2.getByRole('button', { name: /Play With Random Players/i }).click();
    await p2.getByLabel('Your Nickname').fill('MatchPlayer2');
    await p2.getByRole('button', { name: 'Find Match' }).click();
    await p2.waitForURL(/\/room\/[A-Z0-9]+/);

    // Both players see each other in the same lobby
    await expect(p1.getByRole('main').getByText('MatchPlayer2')).toBeVisible();
    await expect(p2.getByRole('main').getByText('MatchPlayer1')).toBeVisible();

    // Update rounds to 1 so full match completes quickly in E2E
    await p1.getByRole('button', { name: 'Change Settings' }).click();
    await p1.getByLabel('Rounds').selectOption('1');
    await p1.getByRole('button', { name: 'Save Settings' }).click();

    await p1.getByRole('button', { name: 'Start Game' }).click();

    // Turn 1: MatchPlayer1 draws
    const p1WordBtn = p1.locator('[data-testid^="word-choice-"]').first();
    await expect(p1WordBtn).toBeVisible({ timeout: 10_000 });
    const word1 = (await p1WordBtn.textContent())!.trim();
    await p1WordBtn.click();

    await expect(p1.getByTestId('drawer-secret-word')).toHaveText(word1);

    // Draw a stroke and verify Player 2 browser refresh reconnects into the active game
    const p1Canvas = p1.getByTestId('drawing-canvas');
    const box1 = (await p1Canvas.boundingBox())!;
    await p1.mouse.move(box1.x + 80, box1.y + 80);
    await p1.mouse.down();
    await p1.mouse.move(box1.x + 240, box1.y + 180, { steps: 8 });
    await p1.mouse.up();
    await p2.waitForTimeout(200);

    // Refresh Player 2 mid-round and verify seamless reconnection without duplicate player
    await p2.reload();
    await p2.waitForURL(new RegExp(`/room/${matchedCode}`));
    await expect(p2.getByTestId('word-hint')).toBeVisible({ timeout: 10_000 });
    await expect(p2.getByText('Players (2)')).toBeVisible();

    // Player 2 guesses Turn 1 word
    await p2.getByTestId('guess-input').fill(word1);
    await p2.getByRole('button', { name: 'Send message' }).click();
    await expect(p2.getByText(/ROUND COMPLETE/i)).toBeVisible();

    // Wait for Round Results (7s) -> Turn 2: MatchPlayer2 becomes drawer!
    const p2WordBtn = p2.locator('[data-testid^="word-choice-"]').first();
    await expect(p2WordBtn).toBeVisible({ timeout: 15_000 });
    const word2 = (await p2WordBtn.textContent())!.trim();
    await p2WordBtn.click();

    await expect(p2.getByTestId('drawer-secret-word')).toHaveText(word2);
    await p1.getByTestId('guess-input').fill(word2);
    await p1.getByRole('button', { name: 'Send message' }).click();

    // Wait for Round Results -> Final Results Podium!
    await expect(p1.getByText(/FINAL PODIUM/i)).toBeVisible({ timeout: 15_000 });
    await expect(p2.getByText(/FINAL PODIUM/i)).toBeVisible({ timeout: 15_000 });
    await expect(p1.getByRole('button', { name: 'Play Again' })).toBeVisible();

    await ctx1.close();
    await ctx2.close();
  });
});
