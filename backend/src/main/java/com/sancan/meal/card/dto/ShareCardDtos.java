package com.sancan.meal.card.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class ShareCardDtos {

    private ShareCardDtos() {
    }

    public record ComponentLine(
            String role,
            String roleLabel,
            String name,
            int grams,
            int pct
    ) {
    }

    public record PublishReq(
            @Size(max = 24, message = "餐卡短码不能超过 24 字符")
            String cardCode,
            @Size(max = 32, message = "批次号不能超过 32 字符")
            String batchNo,
            @Size(max = 64, message = "菜名不能超过 64 字符")
            String title,
            Long coverPhotoId,
            @Min(value = 0, message = "位置百分比需在 0–100 之间")
            @Max(value = 100, message = "位置百分比需在 0–100 之间")
            Integer photoPosY,
            @Size(max = 64, message = "复热角标不能超过 64 字符")
            String reheatBadge,
            @Size(max = 255, message = "复热与保存详述不能超过 255 字符")
            String reheatDetail,
            @Size(max = 255, message = "主厨风味批注不能超过 255 字符")
            String flavorNote,
            @Size(max = 255, message = "反焦虑实话不能超过 255 字符")
            String honestQuote,
            @Size(max = 255, message = "过敏原不能超过 255 字符")
            String allergens,
            String sceneTag
    ) {
    }

    public record PublicCardResp(
            String cardCode,
            String batchNo,
            LocalDate cookDate,
            String title,
            Integer photoPosY,
            int weightG,
            int kcal,
            BigDecimal proteinG,
            BigDecimal carbG,
            BigDecimal fatG,
            List<ComponentLine> components,
            String reheatBadge,
            String reheatDetail,
            String flavorNote,
            String honestQuote,
            String allergens,
            String sceneTag,
            boolean hasPhoto,
            String coverPhotoDataUrl
    ) {
    }

    public record ShareCardResp(
            Long id,
            String cardCode,
            Long cookRecordId,
            Long dishId,
            String batchNo,
            LocalDate cookDate,
            String title,
            Long coverPhotoId,
            Integer photoPosY,
            int weightG,
            int kcal,
            BigDecimal proteinG,
            BigDecimal carbG,
            BigDecimal fatG,
            List<ComponentLine> components,
            String reheatBadge,
            String reheatDetail,
            String flavorNote,
            String honestQuote,
            String allergens,
            String sceneTag,
            String status,
            LocalDateTime updateTime
    ) {
    }

    public record AdminDraftResp(
            ShareCardResp published,
            PublicCardResp suggested,
            List<Long> recordPhotoIds,
            boolean wxConfigured
    ) {
    }
}
