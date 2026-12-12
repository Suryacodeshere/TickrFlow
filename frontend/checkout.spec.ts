import {test,expect} from '@playwright/test';

test('reserve adjacent seats, restore after reload and retrieve ticket',async ({page})=>{
  expect(new URL(process.env.TEST_DATABASE_URL!).hostname).toBe('127.0.0.1');
  await page.route('**/*',route=>{
    const {hostname}=new URL(route.request().url());
    return hostname==='127.0.0.1' ? route.continue() : route.abort();
  });
  await page.goto('/login?event=1');
  await page.locator('#email').fill('attendee@tickrflow.com');
  await page.locator('#password').fill('password123');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await expect(page).toHaveURL(/events\/1$/);
  await page.getByText('Find lowest-priced seats together').click();
  await expect(page.locator('button[aria-pressed=true]')).toHaveCount(2);
  await page.getByText('Reserve Selected Seats').click();
  await expect(page.getByText('Hold Window Open')).toBeVisible();
  await page.reload();
  await page.getByText('Proceed to Verified Payment').click();
  await page.getByText('Confirm Mock Pay').click();
  await expect(page.getByText('Booking Confirmed!')).toBeVisible();
  await page.getByRole('button',{name:'My Tickets'}).click();
  await page.getByText('View QR').first().click();
  await expect(page.getByAltText('Ticket QR Pass')).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByText('Download QR ticket')).toBeInViewport();
});
