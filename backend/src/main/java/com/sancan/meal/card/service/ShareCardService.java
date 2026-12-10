package com.sancan.meal.card.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sancan.meal.card.dal.dataobject.ShareCardDO;
import com.sancan.meal.card.dal.mapper.ShareCardMapper;
import com.sancan.meal.card.dto.ShareCardDtos;
import com.sancan.meal.common.exception.ErrorCode;
import com.sancan.meal.common.exception.ServiceException;
import com.sancan.meal.config.MealProperties;
import com.sancan.meal.cook.controller.dto.CookContent;
import com.sancan.meal.cook.dal.dataobject.CookPhotoDO;
import com.sancan.meal.cook.dal.mapper.CookPhotoMapper;
import com.sancan.meal.cook.service.CookCalculation;
import com.sancan.meal.cook.service.CookRecordService;
import com.sancan.meal.member.auth.service.WeChatApiClient;
import com.sancan.meal.menu.dal.dataobject.DishDO;
import com.sancan.meal.menu.dal.dataobject.IngredientDO;
import com.sancan.meal.menu.dal.mapper.DishMapper;
import com.sancan.meal.menu.dal.mapper.IngredientMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class ShareCardService {

    public static final String STATUS_PUBLISHED = "PUBLISHED";
    public static final String SCENE_GIFT = "GIFT";
    public static final String SCENE_HOME_KITCHEN = "HOME_KITCHEN";
    public static final String SCENE_CHEF_TABLE = "CHEF_TABLE";

    private static final Pattern CARD_CODE_PATTERN = Pattern.compile("^[0-9a-zA-Z._-]{1,24}$");
    private static final Set<String> ALLOWED_SCENES = Set.of(SCENE_GIFT, SCENE_HOME_KITCHEN, SCENE_CHEF_TABLE);
    private static final Set<String> PUBLIC_LIST_SCENES = Set.of(SCENE_HOME_KITCHEN, SCENE_CHEF_TABLE);
    private static final Set<String> ALLOWED_ENVS = Set.of("release", "trial", "develop");

    private static final Map<String, String> ROLE_LABELS = Map.of(
            "PROTEIN", "主料",
            "STAPLE", "主食",
            "VEGETABLE", "蔬菜",
            "SAUCE", "汤汁",
            "FAT", "油脂酱料",
            "OTHER", "风味"
    );

    private final ShareCardMapper cardMapper;
    private final CookRecordService cookRecordService;
    private final CookPhotoMapper cookPhotoMapper;
    private final DishMapper dishMapper;
    private final IngredientMapper ingredientMapper;
    private final WeChatApiClient weChatApiClient;
    private final MealProperties mealProperties;
    private final ObjectMapper objectMapper;

    public ShareCardService(ShareCardMapper cardMapper,
                            CookRecordService cookRecordService,
                            CookPhotoMapper cookPhotoMapper,
                            DishMapper dishMapper,
                            IngredientMapper ingredientMapper,
                            WeChatApiClient weChatApiClient,
                            MealProperties mealProperties,
                            ObjectMapper objectMapper) {
        this.cardMapper = cardMapper;
        this.cookRecordService = cookRecordService;
        this.cookPhotoMapper = cookPhotoMapper;
        this.dishMapper = dishMapper;
        this.ingredientMapper = ingredientMapper;
        this.weChatApiClient = weChatApiClient;
        this.mealProperties = mealProperties;
        this.objectMapper = objectMapper;
    }

    public ShareCardDtos.AdminDraftResp getAdminDraft(Long cookRecordId) {
        CookRecordService.Detail detail = cookRecordService.detail(cookRecordId);
        ShareCardDO existing = findByCookRecordId(cookRecordId);
        List<Long> photoIds = cookPhotoMapper.selectList(
                        new LambdaQueryWrapper<CookPhotoDO>()
                                .select(CookPhotoDO::getId)
                                .eq(CookPhotoDO::getRecordId, cookRecordId)
                                .orderByDesc(CookPhotoDO::getId))
                .stream()
                .map(CookPhotoDO::getId)
                .toList();

        DishDO dish = detail.dishId() != null ? dishMapper.selectById(detail.dishId()) : null;
        CookCalculation.Plate std = detail.calculation() != null ? detail.calculation().standard() : null;
        List<ShareCardDtos.ComponentLine> components = toComponents(std);

        String defaultCode = "c" + String.format("%03d", cookRecordId);
        String defaultBatch = "#" + String.format("%03d", cookRecordId)
                + (detail.syncedVersionNo() != null ? " · v" + detail.syncedVersionNo() : "");
        String allergens = deriveAllergens(detail.content(), dish);
        String reheatBadge = dish != null && dish.getReheatMethod() != null ? dish.getReheatMethod().trim() : "";
        if (reheatBadge.length() > 64) {
            reheatBadge = reheatBadge.substring(0, 64);
        }
        String reheatDetail = buildDefaultReheatDetail(dish);

        Long previewPhotoId = existing != null && existing.getCoverPhotoId() != null
                ? existing.getCoverPhotoId()
                : (photoIds.isEmpty() ? null : photoIds.get(0));
        String previewDataUrl = previewPhotoId != null ? loadPhotoDataUrl(previewPhotoId, cookRecordId) : null;

        ShareCardDtos.PublicCardResp suggested = new ShareCardDtos.PublicCardResp(
                defaultCode,
                defaultBatch,
                detail.cookDate(),
                detail.dishName() != null && !detail.dishName().isBlank() ? detail.dishName() : detail.title(),
                35,
                std != null ? std.weightG() : 0,
                std != null ? std.nutrients().kcal() : 0,
                std != null ? std.nutrients().proteinG() : BigDecimal.ZERO,
                std != null ? std.nutrients().carbG() : BigDecimal.ZERO,
                std != null ? std.nutrients().fatG() : BigDecimal.ZERO,
                components,
                reheatBadge,
                reheatDetail,
                "",
                "",
                allergens,
                SCENE_GIFT,
                previewPhotoId != null,
                previewDataUrl
        );

        ShareCardDtos.ShareCardResp published = existing != null ? toAdminResp(existing) : null;
        return new ShareCardDtos.AdminDraftResp(published, suggested, photoIds, isWxConfigured());
    }

    @Transactional
    public ShareCardDtos.ShareCardResp publish(Long cookRecordId, ShareCardDtos.PublishReq req) {
        CookRecordService.Detail detail = cookRecordService.detail(cookRecordId);
        CookCalculation.Plate std = detail.calculation() != null ? detail.calculation().standard() : null;
        List<ShareCardDtos.ComponentLine> components = toComponents(std);
        if (std == null || std.weightG() <= 0 || components.isEmpty()) {
            throw new ServiceException(ErrorCode.BAD_REQUEST,
                    "请先在「食材」与「出品」页填齐生重和熟重，算出标准一份后再发餐卡");
        }

        if (req.coverPhotoId() != null) {
            CookPhotoDO photo = cookPhotoMapper.selectById(req.coverPhotoId());
            if (photo == null || !cookRecordId.equals(photo.getRecordId())) {
                throw new ServiceException(ErrorCode.BAD_REQUEST, "封面照片不存在或不属于当前做菜记录");
            }
        }

        ShareCardDO existing = findByCookRecordId(cookRecordId);
        String code = normalizeCode(req.cardCode(), existing != null ? existing.getCardCode()
                : "c" + String.format("%03d", cookRecordId));
        ShareCardDO codeOwner = cardMapper.selectOne(
                new LambdaQueryWrapper<ShareCardDO>().eq(ShareCardDO::getCardCode, code));
        if (codeOwner != null && (existing == null || !existing.getId().equals(codeOwner.getId()))) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "餐卡短码「" + code + "」已被另一条做菜记录占用");
        }

        String sceneTag = req.sceneTag() == null || req.sceneTag().isBlank()
                ? SCENE_GIFT : req.sceneTag().trim().toUpperCase();
        if (!ALLOWED_SCENES.contains(sceneTag)) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "不支持的餐卡场景标签：" + sceneTag);
        }

        DishDO dish = detail.dishId() != null ? dishMapper.selectById(detail.dishId()) : null;
        String fallbackTitle = detail.dishName() != null && !detail.dishName().isBlank()
                ? detail.dishName() : detail.title();
        String title = trimToNull(req.title()) != null ? req.title().trim() : fallbackTitle;
        String batchNo = trimToNull(req.batchNo()) != null
                ? req.batchNo().trim()
                : ("#" + String.format("%03d", cookRecordId));
        String allergens = req.allergens() != null ? trimToNull(req.allergens()) : deriveAllergens(detail.content(), dish);

        ShareCardDO target = existing != null ? existing : new ShareCardDO();
        target.setCardCode(code);
        target.setCookRecordId(cookRecordId);
        target.setDishId(detail.dishId());
        target.setBatchNo(batchNo);
        target.setCookDate(detail.cookDate());
        target.setTitle(title);
        target.setCoverPhotoId(req.coverPhotoId());
        int posY = req.photoPosY() == null ? 35 : Math.max(0, Math.min(100, req.photoPosY()));
        target.setPhotoPosY(posY);
        target.setWeightG(std.weightG());
        target.setKcal(std.nutrients().kcal());
        target.setProteinG(std.nutrients().proteinG());
        target.setCarbG(std.nutrients().carbG());
        target.setFatG(std.nutrients().fatG());
        target.setComponentsJson(writeComponents(components));
        target.setReheatBadge(trimToNull(req.reheatBadge()));
        target.setReheatDetail(trimToNull(req.reheatDetail()));
        target.setFlavorNote(trimToNull(req.flavorNote()));
        target.setHonestQuote(trimToNull(req.honestQuote()));
        target.setAllergens(allergens);
        target.setSceneTag(sceneTag);
        target.setStatus(STATUS_PUBLISHED);

        if (existing == null) {
            cardMapper.insert(target);
        } else {
            cardMapper.updateById(target);
        }
        return toAdminResp(target);
    }

    public ShareCardDtos.PublicCardResp getPublicCard(String cardCode) {
        ShareCardDO card = requirePublishedCard(cardCode);
        return toPublicResp(card, true);
    }

    public CookPhotoDO getPublicPhoto(String cardCode) {
        ShareCardDO card = requirePublishedCard(cardCode);
        if (card.getCoverPhotoId() == null) {
            throw new ServiceException(ErrorCode.NOT_FOUND, "该餐卡未设置封面照片");
        }
        CookPhotoDO photo = cookPhotoMapper.selectById(card.getCoverPhotoId());
        if (photo == null || !card.getCookRecordId().equals(photo.getRecordId())) {
            throw new ServiceException(ErrorCode.NOT_FOUND, "封面照片不存在");
        }
        return photo;
    }

    public List<ShareCardDtos.PublicCardResp> listPublicCards(String sceneTag) {
        String tag = sceneTag == null ? SCENE_HOME_KITCHEN : sceneTag.trim().toUpperCase();
        if (!PUBLIC_LIST_SCENES.contains(tag)) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "仅支持查询 HOME_KITCHEN 或 CHEF_TABLE 场景列表");
        }
        List<ShareCardDO> rows = cardMapper.selectList(
                new LambdaQueryWrapper<ShareCardDO>()
                        .eq(ShareCardDO::getSceneTag, tag)
                        .eq(ShareCardDO::getStatus, STATUS_PUBLISHED)
                        .orderByDesc(ShareCardDO::getId)
                        .last("LIMIT 50"));
        return rows.stream().map(c -> toPublicResp(c, false)).toList();
    }

    public byte[] generateWxacode(Long cookRecordId, String envVersion) {
        cookRecordService.detail(cookRecordId);
        ShareCardDO card = findByCookRecordId(cookRecordId);
        if (card == null || !STATUS_PUBLISHED.equals(card.getStatus())) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "请先保存并发布餐卡，再生成小程序菊花码");
        }
        String env = envVersion == null || envVersion.isBlank() ? "release" : envVersion.trim().toLowerCase();
        if (!ALLOWED_ENVS.contains(env)) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "env 仅支持 release / trial / develop");
        }
        return weChatApiClient.getUnlimitedWxacode(
                card.getCardCode(),
                "pages/card/index",
                env,
                "release".equals(env));
    }

    // ---------------------------------------------------------------- 内部工具

    private ShareCardDO findByCookRecordId(Long cookRecordId) {
        return cardMapper.selectOne(
                new LambdaQueryWrapper<ShareCardDO>().eq(ShareCardDO::getCookRecordId, cookRecordId));
    }

    private ShareCardDO requirePublishedCard(String cardCode) {
        if (cardCode == null || cardCode.isBlank()) {
            throw new ServiceException(ErrorCode.BAD_REQUEST, "餐卡编号不能为空");
        }
        ShareCardDO card = cardMapper.selectOne(
                new LambdaQueryWrapper<ShareCardDO>()
                        .eq(ShareCardDO::getCardCode, cardCode.trim())
                        .eq(ShareCardDO::getStatus, STATUS_PUBLISHED));
        if (card == null) {
            throw new ServiceException(ErrorCode.NOT_FOUND, "餐卡不存在或未发布");
        }
        return card;
    }

    private String normalizeCode(String raw, String fallback) {
        String code = raw == null || raw.isBlank() ? fallback : raw.trim();
        if (!CARD_CODE_PATTERN.matcher(code).matches()) {
            throw new ServiceException(ErrorCode.BAD_REQUEST,
                    "餐卡短码仅支持 1–24 位字母、数字、点、横杠或下划线（微信 scene 限制）");
        }
        return code;
    }

    private List<ShareCardDtos.ComponentLine> toComponents(CookCalculation.Plate std) {
        if (std == null || std.weightG() <= 0 || std.parts() == null) {
            return List.of();
        }
        int total = std.weightG();
        List<ShareCardDtos.ComponentLine> lines = new ArrayList<>();
        for (CookCalculation.PlatePart p : std.parts()) {
            if (p.grams() <= 0) {
                continue;
            }
            int pct = (int) Math.round((p.grams() * 100.0) / total);
            String role = p.role() != null ? p.role() : "OTHER";
            lines.add(new ShareCardDtos.ComponentLine(
                    role,
                    ROLE_LABELS.getOrDefault(role, "风味"),
                    p.name(),
                    p.grams(),
                    pct));
        }
        return lines;
    }

    private String deriveAllergens(CookContent content, DishDO dish) {
        Set<String> set = new LinkedHashSet<>();
        if (content != null && content.ingredients() != null) {
            Set<Long> ids = content.ingredients().stream()
                    .map(CookContent.Ingredient::ingredientId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            if (!ids.isEmpty()) {
                for (IngredientDO ing : ingredientMapper.selectBatchIds(ids)) {
                    splitAllergens(ing.getAllergens(), set);
                }
            }
        }
        if (dish != null) {
            splitAllergens(dish.getExtraAllergens(), set);
        }
        return String.join("、", set);
    }

    private void splitAllergens(String raw, Set<String> target) {
        if (raw == null || raw.isBlank()) {
            return;
        }
        for (String item : raw.split("[,，、;；]")) {
            String trimmed = item.trim();
            if (!trimmed.isEmpty() && !"无".equals(trimmed) && !"none".equalsIgnoreCase(trimmed)) {
                target.add(trimmed);
            }
        }
    }

    private String loadPhotoDataUrl(Long photoId, Long expectedRecordId) {
        if (photoId == null) {
            return null;
        }
        CookPhotoDO photo = cookPhotoMapper.selectById(photoId);
        if (photo == null || photo.getData() == null || !expectedRecordId.equals(photo.getRecordId())) {
            return null;
        }
        String contentType = photo.getContentType() != null ? photo.getContentType() : "image/jpeg";
        return "data:" + contentType + ";base64," + Base64.getEncoder().encodeToString(photo.getData());
    }

    private ShareCardDtos.PublicCardResp toPublicResp(ShareCardDO c, boolean includePhotoDataUrl) {
        String dataUrl = includePhotoDataUrl && c.getCoverPhotoId() != null
                ? loadPhotoDataUrl(c.getCoverPhotoId(), c.getCookRecordId())
                : null;
        return new ShareCardDtos.PublicCardResp(
                c.getCardCode(),
                c.getBatchNo(),
                c.getCookDate(),
                c.getTitle(),
                c.getPhotoPosY(),
                c.getWeightG() != null ? c.getWeightG() : 0,
                c.getKcal() != null ? c.getKcal() : 0,
                c.getProteinG(),
                c.getCarbG(),
                c.getFatG(),
                readComponents(c.getComponentsJson()),
                c.getReheatBadge(),
                c.getReheatDetail(),
                c.getFlavorNote(),
                c.getHonestQuote(),
                c.getAllergens(),
                c.getSceneTag(),
                c.getCoverPhotoId() != null,
                dataUrl
        );
    }

    private ShareCardDtos.ShareCardResp toAdminResp(ShareCardDO c) {
        return new ShareCardDtos.ShareCardResp(
                c.getId(),
                c.getCardCode(),
                c.getCookRecordId(),
                c.getDishId(),
                c.getBatchNo(),
                c.getCookDate(),
                c.getTitle(),
                c.getCoverPhotoId(),
                c.getPhotoPosY(),
                c.getWeightG() != null ? c.getWeightG() : 0,
                c.getKcal() != null ? c.getKcal() : 0,
                c.getProteinG(),
                c.getCarbG(),
                c.getFatG(),
                readComponents(c.getComponentsJson()),
                c.getReheatBadge(),
                c.getReheatDetail(),
                c.getFlavorNote(),
                c.getHonestQuote(),
                c.getAllergens(),
                c.getSceneTag(),
                c.getStatus(),
                c.getUpdateTime()
        );
    }

    private String writeComponents(List<ShareCardDtos.ComponentLine> list) {
        try {
            return objectMapper.writeValueAsString(list);
        } catch (Exception e) {
            throw new ServiceException(ErrorCode.INTERNAL_ERROR, "餐卡组件序列化失败");
        }
    }

    private List<ShareCardDtos.ComponentLine> readComponents(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {
            });
        } catch (Exception e) {
            return List.of();
        }
    }

    private boolean isWxConfigured() {
        String appId = mealProperties.getWx().getAppId();
        String secret = mealProperties.getWx().getAppSecret();
        return appId != null && !appId.isBlank() && secret != null && !secret.isBlank();
    }

    private String buildDefaultReheatDetail(DishDO dish) {
        if (dish == null) {
            return "";
        }
        List<String> parts = new ArrayList<>();
        if (dish.getReheatMethod() != null && !dish.getReheatMethod().isBlank()) {
            parts.add(dish.getReheatMethod().trim());
        }
        if (dish.getStorageMethod() != null && !dish.getStorageMethod().isBlank()) {
            parts.add(dish.getStorageMethod().trim());
        }
        String joined = String.join(" · ", parts);
        return joined.length() > 255 ? joined.substring(0, 255) : joined;
    }

    private String trimToNull(String val) {
        if (val == null) {
            return null;
        }
        String t = val.trim();
        return t.isEmpty() ? null : t;
    }
}
