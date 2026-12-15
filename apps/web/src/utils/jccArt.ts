/**
 * 金铲黄 3D 插画图集索引映射（对应 public/jcc/goods.webp 0-11 与 extras.webp 12-23）
 */
export function getCategoryArtId(name: string): number {
  if (/果/.test(name)) return 0;
  if (/干货|菌|菇|坚果|笋/.test(name)) return 1;
  if (/米|面|粮|油|调料/.test(name)) return 2;
  if (/茶/.test(name)) return 3;
  if (/零食|小吃|薯|糖|饼/.test(name)) return 4;
  if (/生活|百货|纸|洗护/.test(name)) return 5;
  if (/菜|蔬/.test(name)) return 6;
  if (/肉|禽|蛋|奶/.test(name)) return 7;
  if (/药|医|保健/.test(name)) return 20;
  if (/酒|茅台|汾酒/.test(name)) return 21;
  if (/槟榔/.test(name)) return 22;
  if (/日用|食品|蜜|饮/.test(name)) return 23;
  return 9; // 全部商品竹篮
}

export function isCustomUploadedIcon(iconUrl?: string | null): boolean {
  return Boolean(iconUrl && iconUrl.startsWith('/api/v1/uploads/'));
}
