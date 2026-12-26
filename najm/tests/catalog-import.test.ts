import assert from 'node:assert/strict';
import { parseProductsCsv } from '../lib/catalog';

// Shopify product export: one row per variant, extra photo rows, grouped by Handle
const shopify = [
  'Handle,Title,Body (HTML),Vendor,Product Category,Type,Tags,Published,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant SKU,Variant Price,Variant Compare At Price,Image Src,Image Position,Variant Image,Cost per item,Status',
  'abaya-black,Black Abaya,<p>Soft</p>,Shop,Apparel > Dresses,Abayas,"Winter, Sale",TRUE,Size,M,Color,Black,AB-M,1200,1500,https://cdn.shopify.com/a1.jpg,1,,700,active',
  'abaya-black,,,,,,,,,L,,Black,AB-L,1200,1500,https://cdn.shopify.com/a2.jpg,2,,700,',
  'abaya-black,,,,,,,,,XL,,Black,AB-XL,1300,1500,,,https://cdn.shopify.com/a3.jpg,750,',
  'cap,Cap,,,,Hats,,TRUE,Title,Default Title,,,CAP1,90,,https://cdn.shopify.com/c.jpg,1,,,draft',
  'no-price,Broken,,,,,,,Title,Default Title,,,,,,,,,,active',
  ',orphan row,,,,,,,,,,,,,,,,,,',
].join('\n');
const s = parseProductsCsv(shopify);
assert.equal(s.from, 'shopify');
assert.equal(s.products.length, 2, 'two readable products');
const ab = s.products.find((x) => x.product.name === 'Black Abaya')!.product;
assert.equal(ab.price, 1200); assert.equal(ab.compare_at, 1500); assert.equal(ab.cost, 700); assert.equal(ab.category, 'Abayas');
assert.deepEqual(ab.options, [{ label: 'M / Black' }, { label: 'L / Black' }, { label: 'XL / Black', price: 1300 }], 'variants become options, own price only when it differs');
assert.equal(ab.image, 'https://cdn.shopify.com/a1.jpg'); assert.deepEqual(ab.images, ['https://cdn.shopify.com/a1.jpg', 'https://cdn.shopify.com/a2.jpg', 'https://cdn.shopify.com/a3.jpg']);
assert.deepEqual(ab.collections, ['Winter', 'Sale'], 'tags become collections');
assert.equal(ab.sku, null, 'a product with several variants keeps no single code');
const cap = s.products.find((x) => x.product.name === 'Cap')!.product;
assert.deepEqual(cap.options, [], 'Shopify "Default Title" is not an option'); assert.equal(cap.sku, 'CAP1'); assert.equal(cap.active, false, 'a draft stays hidden');
assert.deepEqual(s.bad, [6, 7], 'the product without a price and the row without a handle are reported');

// WooCommerce product export: simple and variable products, variations on their own rows
const woo = [
  'ID,Type,SKU,Name,Published,Sale price,Regular price,Categories,Tags,Images,Parent,Attribute 1 name,Attribute 1 value(s),Attribute 2 name,Attribute 2 value(s)',
  '11,simple,MUG,Mug,1,80,100,"Kitchen > Mugs, Gifts",Gift,"https://shop.example/m1.jpg, https://shop.example/m2.jpg",,,,,',
  '12,variable,TEE,T-shirt,1,,,Clothes,,https://shop.example/t.jpg,,Size,"S, M",Color,Red',
  '13,variation,TEE-S,T-shirt - S,1,,150,,,,id:12,Size,S,Color,Red',
  '14,variation,TEE-M,T-shirt - M,1,,170,,,,TEE,Size,M,Color,Red',
  '15,variation,X,Lost,1,,50,,,,id:999,Size,L,,',
  '16,simple,DRAFT,Hidden thing,0,,40,,,,,,,,',
].join('\n');
const w = parseProductsCsv(woo);
assert.equal(w.from, 'woocommerce');
const mug = w.products.find((x) => x.product.name === 'Mug')!.product;
assert.equal(mug.price, 80); assert.equal(mug.compare_at, 100, 'a sale price is charged, the regular price shows struck through');
assert.equal(mug.category, 'Mugs'); assert.deepEqual(mug.images.length, 2); assert.equal(mug.sku, 'MUG');
const tee = w.products.find((x) => x.product.name === 'T-shirt')!.product;
assert.equal(tee.price, 150); assert.deepEqual(tee.options, [{ label: 'S / Red' }, { label: 'M / Red', price: 170 }], 'variations found by id and by parent code');
assert.equal(w.products.find((x) => x.product.name === 'Hidden thing')!.product.active, false);
assert.deepEqual(w.bad, [6], 'a variation whose parent is not in the file is reported');

// the plain sheet is unchanged
assert.equal(parseProductsCsv('name,price\nCap,90\n').from, undefined);
console.log('catalog import (Shopify, WooCommerce) ok');
