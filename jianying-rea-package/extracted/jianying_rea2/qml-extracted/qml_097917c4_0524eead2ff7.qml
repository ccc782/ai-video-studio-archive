'import QtQuick
import QtQuick.Window
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects

import GeneralBiz
import GeneralBizUI
import FusionUI
import VECreator
import Purchase
import VipBiz

Item {
	id: root

	property string vimoKey: "export_finished_vip_card_pc"
	readonly property string settingsEnablePath: "vip_resource_position_second_config.native_export_finished_card_enable"
	readonly property string defaultTitleColor: "#FFFFFF"
	readonly property string defaultButtonTextColor: "#000000"
	readonly property string defaultButtonBgColor: CAPCUT
		? (VipPurchaseSettings.svipEnable
			? "linear-gradient(269.93deg, #C480FF 0%, #A3F0FF 99.89%)"
			: "linear-gradient(93.4deg, #E0B9FF -48.69%, #B9FFFB 135.94%)")
		: "linear-gradient(94.82deg, #2FD6EA 0%, #BEF2FF 46.04%, #EEF5FE 69.42%, #FDC7EC 100%)"
	property int reqIndex: 0
	property bool isEnable: false
	property bool vipEnable: VipPurchaseSettings.enable
	property bool hasServerData: false

	// 定义资源位数据结构
	property var dataObject: {
        "activity_id": "",
        "schema_url": "",
        "title_txt": "",
        "title_color": "",
        "content_list": [
            {
                "content_txt": "",
                "content_color": ""
            }
        ],
        "button": {
            "btn_txt": "",
            "btn_bg_color": "",
            "btn_txt_color": ""
        },
        "benefit_list": [
            {
                "icon_url": "",
                "content_txt": "",
                "content_color": ""
            }
        ]
    }
	width: 344
	height: content.height
	visible: root.isEnable && root.vipEnable && root.hasServerData

	VipVisibleDetect {
		id: vipVisibleCheck
		isEnable: root.isEnable && root.vipEnable && root.hasServerData
		onParentVisibilityChanged: function(isVisible) {
			if(isVisible) {
				// 除了构造外的visible，靠递归检查上报
				AdQmlContext.trackGeneralAdPlacement(root.vimoKey, AdQmlContext.KShow, root.dataObject.schema_url, 0 , "")
			}
		}
	}

	Component.onCompleted: {
		if (!root.vipEnable) { return }
		root.isEnable = AdQmlContext.getConfigValue(settingsEnablePath, false)
		if (!root.isEnable) { return }
		updateAdData()
	}

	Connections { 
        target: AdQmlContext
        onSigAccountStateUpdated: {
            updateAdData()
        }
        onSigAccountSubscribeUpdated: {
            updateAdData()
        }
    }

	function updateAdData(){
		if (!root.vipEnable) { return }
		if (!root.isEnable) { return }
		hasServerData = false
		AdQmlContext.requestAdData(root.vimoKey, ++reqIndex, true, function(index, result, data) {
			if(index != root.reqIndex){ return }

			if(result){
				try {
					let jsonData = JSON.parse(data)
					let material = jsonData ? jsonData.material : null
					if (material && typeof material === "object" && !Array.isArray(material) && Object.keys(material).length > 0) {
						dataObject = material
						hasServerData = true
					}
				} catch(e){
					console.log("parseJsonData error: " + e)
				}
			}
			if(root.hasServerData && vipVisibleCheck.isParentChainVisible){
				AdQmlContext.trackGeneralAdPlacement(root.vimoKey, AdQmlContext.KShow, root.dataObject.schema_url || "", 0, "")
			}
		})
	}

	VimoColorBgRect {
		anchors.fill: parent
		radius: 8
		bgImageFillMode: Image.Stretch
		bgColor: "qrc:/VipBiz/vip_ad_view/resources/feature_card_bg_lv.png"
	}

	ColumnLayout {
		id: content
		width: parent.width
		height: implicitHeight
		spacing: 0

		Item {
			Layout.preferredHeight: 16
		}

		AdVipIconTag {
			Layout.preferredWidth: width
			Layout.preferredHeight: height
			Layout.leftMargin: 16
		}
		
		Item {
			Layout.preferredHeight: 4
		}

		VimoColorText {
			Layout.fillWidth: true
			Layout.leftMargin: 16
			Layout.rightMargin: 16
			Layout.preferredHeight: implicitHeight
			wrapMode: Text.WordWrap
			font: LVFont.H6Headline14
			vimoTextColor: root.dataObject.title_color || root.defaultTitleColor
			text: root.dataObject.title_txt || ""
			visible: text.length > 0
		}

		Item {
			Layout.preferredHeight: 12
		}

		VimoFeatureListView {
			property int count: Array.isArray(root.dataObject.benefit_list) ? root.dataObject.benefit_list.length : 0
			Layout.fillWidth: true
			Layout.leftMargin: 16
			Layout.rightMargin: 16
			Layout.preferredHeight: height
			itemWidth: count > 0 ? (root.width - 16 - 16 - (8 * (count - 1))) / count : 0
			itemHeight: 52
			itemSpacing: 8
			inputArr: (Array.isArray(root.dataObject.benefit_list) ? root.dataObject.benefit_list : []).map(function(item) { return {"icon_url": item.icon_url, "content_txt": item.content_txt, "content_color": (item.content_color && item.content_color.length > 0) ? item.content_color : "#7A7A7A"} })
        }

		Item {
			Layout.preferredHeight: 16
		}

		VimoColorBtn {
			Layout.fillWidth: true
			Layout.leftMargin: 16
			Layout.rightMargin: 16
			Layout.preferredHeight: 28
            btnFont: LVFont.SubtitleMedium12

			btnText: root.dataObject.button ? root.dataObject.button.btn_txt || "" : ""
			btnTextColor: root.dataObject.button && root.dataObject.button.btn_txt_color
				? root.dataObject.button.btn_txt_color
				: root.defaultButtonTextColor
			btnBgColor: root.dataObject.button && root.dataObject.button.btn_bg_color
				? root.dataObject.button.btn_bg_color
				: root.defaultButtonBgColor
			MouseArea {
				anchors.fill: parent
				onClicked: { 
					AdQmlContext.postDeepLink(root.vimoKey, root.dataObject.schema_url || "")
					AdQmlContext.trackGeneralAdPlacement(root.vimoKey, AdQmlContext.KClick, root.dataObject.schema_url || "", 0 , "")
				}    
			}
		}   

		Item {
			Layout.preferredHeight: 16
		}
	}

}
