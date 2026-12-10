package com.sancan.meal.card.controller;

import com.sancan.meal.card.dto.ShareCardDtos;
import com.sancan.meal.card.service.ShareCardService;
import com.sancan.meal.common.api.CommonResult;
import com.sancan.meal.common.security.Permission;
import com.sancan.meal.common.security.RequirePermission;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 后台从做菜记录生成/更新对外可分享餐卡，并可生成小程序菊花码。 */
@RestController
@RequestMapping("/admin/meal/cook-records")
public class AdminShareCardController {

    private final ShareCardService service;

    public AdminShareCardController(ShareCardService service) {
        this.service = service;
    }

    @RequirePermission(Permission.MENU_READ)
    @GetMapping("/{id}/share-card")
    public CommonResult<ShareCardDtos.AdminDraftResp> draft(@PathVariable Long id) {
        return CommonResult.ok(service.getAdminDraft(id));
    }

    @RequirePermission(Permission.DISH_WRITE)
    @PostMapping("/{id}/share-card")
    public CommonResult<ShareCardDtos.ShareCardResp> publish(@PathVariable Long id,
                                                             @Valid @RequestBody ShareCardDtos.PublishReq req) {
        return CommonResult.ok(service.publish(id, req));
    }

    @RequirePermission(Permission.MENU_READ)
    @GetMapping("/{id}/share-card/wxacode")
    public ResponseEntity<byte[]> wxacode(@PathVariable Long id,
                                          @RequestParam(defaultValue = "release") String env) {
        byte[] png = service.generateWxacode(id, env);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.noStore())
                .body(png);
    }
}
