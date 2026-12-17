import {
  ColorMode,
  PaperSize,
  PrinterSetupStatus,
  PrinterStatus,
  PrismaClient,
  ShopStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const rahulShop = await prisma.shop.upsert({
    where: { slug: "rahul-xerox" },
    update: {
      name: "Rahul Xerox & Printing",
      addressLine: "Main Market",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.ACTIVE,
      maxCopies: 100,
      rating: 4.8,
      completedOrdersLabel: "325+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Counter #1 — Main Desk",
    },
    create: {
      id: "shop_1001",
      slug: "rahul-xerox",
      name: "Rahul Xerox & Printing",
      addressLine: "Main Market",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.ACTIVE,
      maxCopies: 100,
      rating: 4.8,
      completedOrdersLabel: "325+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Counter #1 — Main Desk",
    },
  });

  await prisma.printer.upsert({
    where: { shopId: rahulShop.id },
    update: {
      name: "Canon imageRUNNER Main",
      modelName: "Canon imageRUNNER 2625i",
      status: PrinterStatus.ONLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: ["A4", "A3"],
      },
    },
    create: {
      shopId: rahulShop.id,
      name: "Canon imageRUNNER Main",
      modelName: "Canon imageRUNNER 2625i",
      status: PrinterStatus.ONLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: ["A4", "A3"],
      },
    },
  });

  const rahulRates = [
    { paperSize: PaperSize.A4, colorMode: ColorMode.BW, pricePerPagePaise: 200 },
    { paperSize: PaperSize.A4, colorMode: ColorMode.COLOR, pricePerPagePaise: 1000 },
    { paperSize: PaperSize.A3, colorMode: ColorMode.BW, pricePerPagePaise: 500 },
    { paperSize: PaperSize.A3, colorMode: ColorMode.COLOR, pricePerPagePaise: 2000 },
  ];

  for (const rate of rahulRates) {
    await prisma.shopPricing.upsert({
      where: {
        shopId_paperSize_colorMode_version: {
          shopId: rahulShop.id,
          paperSize: rate.paperSize,
          colorMode: rate.colorMode,
          version: 1,
        },
      },
      update: { pricePerPagePaise: rate.pricePerPagePaise, active: true },
      create: {
        shopId: rahulShop.id,
        paperSize: rate.paperSize,
        colorMode: rate.colorMode,
        pricePerPagePaise: rate.pricePerPagePaise,
        active: true,
        version: 1,
      },
    });
  }

  const campusShop = await prisma.shop.upsert({
    where: { slug: "campus-print-hub" },
    update: {
      name: "Campus Print Hub",
      addressLine: "University Gate Road",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.ACTIVE,
      maxCopies: 50,
      rating: 4.6,
      completedOrdersLabel: "180+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Self-Pickup Tray A",
    },
    create: {
      id: "shop_1002",
      slug: "campus-print-hub",
      name: "Campus Print Hub",
      addressLine: "University Gate Road",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.ACTIVE,
      maxCopies: 50,
      rating: 4.6,
      completedOrdersLabel: "180+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Self-Pickup Tray A",
    },
  });

  await prisma.printer.upsert({
    where: { shopId: campusShop.id },
    update: {
      name: "HP LaserJet Pro M404",
      modelName: "HP LaserJet Pro M404dn",
      status: PrinterStatus.ONLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: false,
        duplex: false,
        scan: false,
        xerox: true,
        paperSizes: ["A4"],
      },
    },
    create: {
      shopId: campusShop.id,
      name: "HP LaserJet Pro M404",
      modelName: "HP LaserJet Pro M404dn",
      status: PrinterStatus.ONLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: false,
        duplex: false,
        scan: false,
        xerox: true,
        paperSizes: ["A4"],
      },
    },
  });

  await prisma.shopPricing.upsert({
    where: {
      shopId_paperSize_colorMode_version: {
        shopId: campusShop.id,
        paperSize: PaperSize.A4,
        colorMode: ColorMode.BW,
        version: 1,
      },
    },
    update: { pricePerPagePaise: 150, active: true },
    create: {
      shopId: campusShop.id,
      paperSize: PaperSize.A4,
      colorMode: ColorMode.BW,
      pricePerPagePaise: 150,
      active: true,
      version: 1,
    },
  });

  const offlineShop = await prisma.shop.upsert({
    where: { slug: "city-copy-offline" },
    update: {
      name: "City Copy & Binding",
      addressLine: "Lalpur Chowk",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.INACTIVE,
      maxCopies: 100,
      rating: 4.5,
      completedOrdersLabel: "90+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Main Counter",
    },
    create: {
      id: "shop_1003",
      slug: "city-copy-offline",
      name: "City Copy & Binding",
      addressLine: "Lalpur Chowk",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.INACTIVE,
      maxCopies: 100,
      rating: 4.5,
      completedOrdersLabel: "90+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Main Counter",
    },
  });

  await prisma.printer.upsert({
    where: { shopId: offlineShop.id },
    update: {
      name: "Xerox WorkCentre",
      modelName: "Xerox WorkCentre 7835",
      status: PrinterStatus.OFFLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: ["A4", "A3"],
      },
    },
    create: {
      shopId: offlineShop.id,
      name: "Xerox WorkCentre",
      modelName: "Xerox WorkCentre 7835",
      status: PrinterStatus.OFFLINE,
      setupStatus: PrinterSetupStatus.CONFIGURED,
      capabilitiesJson: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: ["A4", "A3"],
      },
    },
  });

  console.log("Seeded SmartPrint development shops:", [
    rahulShop.slug,
    campusShop.slug,
    offlineShop.slug,
  ]);
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
