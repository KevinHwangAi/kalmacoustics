#!/usr/bin/env python3
"""Repeatable asset synchronizer for KalmSpace B2B Website."""
import os
import shutil

DOCS = "/Users/Kevin/FDE_Projects/KalmSpace_Docs"
WA_CAT = os.path.join(DOCS, "WhatsApp_FB_Catalog_2026")
WA_PKG = os.path.join(WA_CAT, "WhatsApp_7款商品独立上架包")
CLEAN_IMGS = os.path.join(DOCS, "Catalog_Builder", "assets", "clean_imgs")
DOC_IMGS = os.path.join(DOCS, "Catalog_Builder", "assets", "doc_imgs")
SHORTS = os.path.join(DOCS, "Product_Video_3D_2026", "Series_Shorts")
WEB_ASSETS = "/Users/Kevin/FDE_Projects/kalmspace-web/assets"

COPIES = [
    # 7 Clean 1:1 Commercial Scene Photos
    (os.path.join(WA_CAT, "clean_photos", "01_KS-S_1P_Solo_Booth.jpg"), "products/clean/ks-s.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "02_KS-M1_1-2P_Work_Telehealth_Pod.jpg"), "products/clean/ks-m1.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "03_KS-M2_2P_Consultation_Pod.jpg"), "products/clean/ks-m2.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "04_KS-L_4P_Meeting_Pod.jpg"), "products/clean/ks-l.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "05_KS-XL_6P_Boardroom_Pod.jpg"), "products/clean/ks-xl.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "06_KS-ALU_Full_Aluminum_Covered_Terrace_Pod.jpg"), "products/clean/ks-alu.jpg"),
    (os.path.join(WA_CAT, "clean_photos", "07_KS-STUDIO_Livestream_Podcast_Pod.jpg"), "products/clean/ks-studio.jpg"),

    # 14 Real Factory / Showroom / Hardware 1:1 Photos
    (os.path.join(WA_PKG, "01_KS-S_单人电话与录播舱", "2_实拍副图1_单人舱深蓝内饰.jpg"), "products/real/ks-s-real-1.jpg"),
    (os.path.join(WA_PKG, "01_KS-S_单人电话与录播舱", "3_实拍副图2_多层隔音墙截面.jpg"), "products/real/ks-s-real-2.jpg"),
    (os.path.join(WA_PKG, "02_KS-M1_1-2人办公与远程问诊舱", "2_实拍副图1_展厅黑框真机外观.jpg"), "products/real/ks-m1-real-1.jpg"),
    (os.path.join(WA_PKG, "02_KS-M1_1-2人办公与远程问诊舱", "3_实拍副图2_真人电脑办公空间比例.jpg"), "products/real/ks-m1-real-2.jpg"),
    (os.path.join(WA_PKG, "03_KS-M2_2人洽谈与政务咨询舱", "2_实拍副图1_高隔音吸音内舱实拍.jpg"), "products/real/ks-m2-real-1.jpg"),
    (os.path.join(WA_PKG, "03_KS-M2_2人洽谈与政务咨询舱", "3_实拍副图2_智能触控与调光开关.jpg"), "products/real/ks-m2-real-2.jpg"),
    (os.path.join(WA_PKG, "04_KS-L_4人商务会议静音舱", "2_实拍副图1_展厅纯白4人舱正面真机.jpg"), "products/real/ks-l-real-1.jpg"),
    (os.path.join(WA_PKG, "04_KS-L_4人商务会议静音舱", "3_实拍副图2_内部双排真皮沙发与橡木桌.jpg"), "products/real/ks-l-real-2.jpg"),
    (os.path.join(WA_PKG, "05_KS-XL_6人高管视频会议与会诊舱", "2_实拍副图1_展厅宽幅三玻璃4-6人定制真机.jpg"), "products/real/ks-xl-real-1.jpg"),
    (os.path.join(WA_PKG, "05_KS-XL_6人高管视频会议与会诊舱", "3_实拍副图2_10cm叉车脚免熏蒸出口木箱.jpg"), "products/real/ks-xl-real-2.jpg"),
    (os.path.join(WA_PKG, "06_KS-ALU_全铝金属外壳半户外中庭旗舰舱", "2_实拍副图1_外覆铝合金多层墙体截面样块.jpg"), "products/real/ks-alu-real-1.jpg"),
    (os.path.join(WA_PKG, "06_KS-ALU_全铝金属外壳半户外中庭旗舰舱", "3_实拍副图2_双层中空钢化隔音玻璃微距.jpg"), "products/real/ks-alu-real-2.jpg"),
    (os.path.join(WA_PKG, "07_KS-STUDIO_专业直播与播客录音室静音舱", "2_实拍副图1_展厅吸音工作舱真机实拍.jpg"), "products/real/ks-studio-real-1.jpg"),
    (os.path.join(WA_PKG, "07_KS-STUDIO_专业直播与播客录音室静音舱", "3_实拍副图2_4000K线性灯与双侧迷宫静音风口.jpg"), "products/real/ks-studio-real-2.jpg"),

    # Workshop & Export Crate Extra Photos
    (os.path.join(DOC_IMGS, "photo_2.png"), "products/real/workshop-assembly.png"),
    (os.path.join(SHORTS, "FB_Covers", "photo_bases", "ep4_photo.jpg"), "products/real/forklift-crate-wide.jpg"),
    (os.path.join(SHORTS, "FB_Covers", "photo_bases", "ep1_photo.jpg"), "products/clean/hero-fallback.jpg"),

    # 4 Wall Cross-Section Engineering Samples
    (os.path.join(CLEAN_IMGS, "ai_tier1_lite.jpg"), "tiers/tier1-lite.jpg"),
    (os.path.join(CLEAN_IMGS, "ai_tier2_std.jpg"), "tiers/tier2-standard.jpg"),
    (os.path.join(CLEAN_IMGS, "ai_tier3_pro.jpg"), "tiers/tier3-flagship.jpg"),
    (os.path.join(CLEAN_IMGS, "ai_tier4_alu_flagship.jpg"), "tiers/tier4-aluminum.jpg"),

    # 5 Video Covers
    (os.path.join(SHORTS, "FB_Covers", "EP01_FB_Cover_MultiScene_Quiet_Pods.jpg"), "covers/ep01.jpg"),
    (os.path.join(SHORTS, "FB_Covers", "EP02_FB_Cover_4Tier_Wall_Outdoor_Aluminum.jpg"), "covers/ep02.jpg"),
    (os.path.join(SHORTS, "FB_Covers", "EP03_FB_Cover_1-6P_Custom_CAD_Zero_Mold.jpg"), "covers/ep03.jpg"),
    (os.path.join(SHORTS, "FB_Covers", "EP04_FB_Cover_10cm_Forklift_Export_Crate.jpg"), "covers/ep04.jpg"),
    (os.path.join(SHORTS, "FB_Covers", "EP05_FB_Cover_Silent_Airflow_Custom_RAL.jpg"), "covers/ep05.jpg"),

    # 5 Short Videos + Factory CNC Video
    (os.path.join(SHORTS, "EP01_Acoustic_Isolation_40dB_VO_Subtitled.mp4"), "videos/ep01.mp4"),
    (os.path.join(SHORTS, "EP02_4Tier_Wall_Full_Aluminum_VO_Subtitled.mp4"), "videos/ep02.mp4"),
    (os.path.join(SHORTS, "EP03_Lineup_Custom_CAD_Sizing_VO_Subtitled.mp4"), "videos/ep03.mp4"),
    (os.path.join(SHORTS, "EP04_Forklift_Crate_Global_Export_VO_Subtitled.mp4"), "videos/ep04.mp4"),
    (os.path.join(SHORTS, "EP05_Labyrinth_Airflow_Custom_RAL_VO_Subtitled.mp4"), "videos/ep05.mp4"),
    (os.path.join(DOCS, "Video_Edits_2026", "KalmSpace_Factory_Intro_Pure_47s_Subtitled.mp4"), "videos/factory-intro-full-48s.mp4"),

    # Official Brand Logo & 2026 English Product Catalog PDF
    (os.path.join(DOC_IMGS, "logo.jpg"), "brand/logo-full.jpg"),
    (os.path.join(DOCS, "KalmSpace_Product_Catalog_2026_EN.pdf"), "docs/KalmSpace_Product_Catalog_2026_EN.pdf"),
]


def main():
    copied = 0
    for src, rel_dst in COPIES:
        dst = os.path.join(WEB_ASSETS, rel_dst)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        copied += 1
    print(f"Successfully synchronized {copied} assets into {WEB_ASSETS}")


if __name__ == "__main__":
    main()
