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
  await expect(page.locator('button[data-seat][aria-pressed=true]')).toHaveCount(2);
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

test('private demo survives reload, updates organizer sales and admits only once',async ({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  const calls:string[]=[];
  page.on('request',request=>{if(request.url().includes('/api/'))calls.push(request.url());});
  await page.goto('/demo');
  await page.getByRole('button',{name:'Zoom in'}).click();
  await page.getByRole('button',{name:'Reset zoom'}).click();
  await page.getByText('Find seats together').click();
  await expect(page.locator('[data-seat][aria-pressed=true]')).toHaveCount(3);
  const shortcut=page.getByRole('button',{name:/Review order/});
  await expect(shortcut).toBeInViewport();
  await shortcut.click();
  await expect(page.getByText('Reserve for 5 minutes')).toBeInViewport();
  await expect(shortcut).toBeHidden();
  await page.getByText('Reserve for 5 minutes').click();
  await expect(page.getByText(/Simulate payment/)).toBeVisible();
  await page.reload();
  await page.getByText(/Simulate payment/).click();
  await expect(page.getByText('Booking confirmed')).toBeVisible();
  await page.getByText('View organizer dashboard').click();
  await expect(page.getByText('43',{exact:true})).toBeVisible();
  await page.getByLabel('Date range').selectOption('30');
  await page.getByLabel('Sales metric').selectOption('orders');
  await page.getByText('Admit group').click();
  await expect(page.getByRole('button',{name:'Group admitted'})).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('button',{name:'Group admitted'})).toBeDisabled();
  const other=await context.newPage();
  await other.goto('/demo/organizer');
  await expect(other.getByText('Try as attendee')).toBeVisible();
  await other.close();
  await page.getByText('Reset demo').click();
  await expect(page.getByText('Try as attendee')).toBeVisible();
  expect(calls).toEqual([]);
});

test('local race measures real IndexedDB conflicts',async ({page})=>{
  await page.goto('/demo/race');
  await page.getByText('Run in browser').click();
  await expect(page.getByText('IndexedDB',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Buyer [0-9]+ won/})).toHaveCount(1);
  await expect(page.getByRole('button',{name:/Buyer [0-9]+ conflict/})).toHaveCount(49);
});
