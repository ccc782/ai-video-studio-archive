import QtQuick
import GeneralBizUI
import FusionUI
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects

import GeneralBiz
import VipBiz
import VECreator

Item {
	id: root

	property int radius: 6
	property string bgColor: ""
	property var bgItem: null
	property var bgImageFillMode: Image.PreserveAspectCrop
	
	onBgColorChanged: {
		if(bgItem !== null){
			bgItem.destroy()
			bgItem = null
		}

		let vimoValueType = AdQmlContext.adFunc.getVimoValueType(bgColor)

		if(vimoValueType == AdQmlContext.adFunc.vimoValueRgbaColor){	// 纯色值的背景色
			bgItem = colorBgRectCom.createObject(root)
			bgItem.color = AdQmlContext.adFunc.transferVimoValueToColor(bgColor)
		} else if(vimoValueType == AdQmlContext.adFunc.vimoValueHexColor){	// 纯色值的背景色
			bgItem = colorBgRectCom.createObject(root)
			bgItem.color = AdQmlContext.adFunc.transferVimoValueToColor(bgColor)
		} else if(vimoValueType == AdQmlContext.adFunc.vimoValueLinearGradient){	// 渐变色值的背景色
			bgItem = linearGradientBgRectCom.createObject(root)
			bgItem.cssGradient = bgColor
		} else if(vimoValueType == AdQmlContext.adFunc.vimoValueUrl){	// 背景是一个图片链接
			bgItem = imageBgRectCom.createObject(root)
			bgItem.iconUrl = bgColor
		} else if(vimoValueType == AdQmlContext.adFunc.vimoValueLocalFile){	// 背景是一个本地图片链接
			bgItem = imageBgRectCom.createObject(root)
			bgItem.source = bgColor
		}

		if(bgItem == null){
			bgItem = vipColorRectCom.createObject(root)
		}

		bgItem.parent = root
	}
	
	Component {
		id: colorBgRectCom
		Rectangle {
			anchors.fill: parent
			radius: root.radius
			clip: true
		}
	}

	Component {
		id: linearGradientBgRectCom
		CssLinearGradientItem {
			anchors.fill: parent
			radius: root.radius
		}
	}

	Component {
		id: imageBgRectCom

		Image {
			id: imageBgRectItem
			property var iconUrl: ""
            onIconUrlChanged: {
                AdQmlContext.getDownloadFile(iconUrl, function(result){
					let data = JSON.parse(result)
					if(data.url == imageBgRectItem.iconUrl) {
						source = data.filePath
					}
                })
            }
			anchors.fill: parent
			sourceSize: AppPerformanceGlobalConfig.qmlImageSourceSizeEnable
						? AppPerformanceGlobalConfig.imageSourceSizeForItem(this, source, width, height)
						: undefined
			smooth: true
			antialiasing: true
			layer.enabled: true
			layer.effect: OpacityMask {
					maskSource: Rectangle{
					width: imageBgRectItem.width
					height: imageBgRectItem.height
					radius: root.radius
				}
			}
		}
	}

	Component {
		id: vipColorRectCom
		VipBrandGradientColor {
			anchors.fill: parent
			radius: root.radius
		}
	}

}
