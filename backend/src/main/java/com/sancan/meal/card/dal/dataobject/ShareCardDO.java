package com.sancan.meal.card.dal.dataobject;

import com.baomidou.mybatisplus.annotation.TableName;
import com.sancan.meal.common.po.BaseDO;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 餐卡快照：由做菜记录生成对外可分享单餐卡（物理隔离原始生重配方、步骤与成本）。
 */
@Data
@EqualsAndHashCode(callSuper = true)
@TableName("meal_share_card")
public class ShareCardDO extends BaseDO {

    private String cardCode;
    private Long cookRecordId;
    private Long dishId;
    private String batchNo;
    private LocalDate cookDate;
    private String title;
    private Long coverPhotoId;
    private Integer photoPosY;
    private Integer weightG;
    private Integer kcal;
    private BigDecimal proteinG;
    private BigDecimal carbG;
    private BigDecimal fatG;
    private String componentsJson;
    private String reheatBadge;
    private String reheatDetail;
    private String flavorNote;
    private String honestQuote;
    private String allergens;
    /** GIFT 投喂 / HOME_KITCHEN 家宴选单 / CHEF_TABLE 板前预约。 */
    private String sceneTag;
    private String status;
}
