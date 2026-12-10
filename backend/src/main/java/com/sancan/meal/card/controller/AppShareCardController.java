package com.sancan.meal.card.controller;

import com.sancan.meal.card.dto.ShareCardDtos;
import com.sancan.meal.card.service.ShareCardService;
import com.sancan.meal.common.api.CommonResult;
import com.sancan.meal.cook.dal.dataobject.CookPhotoDO;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.concurrent.TimeUnit;

/** 小程序公开餐卡只读接口（免登录、物理隔离原始生重 BOM 与步骤 SOP）。 */
@RestController
@RequestMapping("/app/cards")
public class AppShareCardController {

    private final ShareCardService service;

    public AppShareCardController(ShareCardService service) {
        this.service = service;
    }

    @GetMapping("/{code}")
    public CommonResult<ShareCardDtos.PublicCardResp> detail(@PathVariable String code) {
        return CommonResult.ok(service.getPublicCard(code));
    }

    @GetMapping("/{code}/photo")
    public ResponseEntity<byte[]> photo(@PathVariable String code) {
        CookPhotoDO photo = service.getPublicPhoto(code);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.getContentType()))
                .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                .body(photo.getData());
    }

    /** 预留给下一阶段 home kitchen / chef table 选单列表的公开只读接口（禁止枚举 GIFT）。 */
    @GetMapping
    public CommonResult<List<ShareCardDtos.PublicCardResp>> list(
            @RequestParam(defaultValue = "HOME_KITCHEN") String sceneTag) {
        return CommonResult.ok(service.listPublicCards(sceneTag));
    }
}
