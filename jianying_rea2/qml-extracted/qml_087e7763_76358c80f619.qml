
.import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI
import VipBiz

Item {
	id: root
    required property AIWriteViewModel viewModel
    
	width: parent.width
	height: content.height

	signal startBtnClicked

	Component.onCompleted: {
	}

	QUIShapeRectangle {
		id: background
		anchors {
			fill: parent
		}
		radius:  8
		color: mouseArea.containsMouse ? LVColor.White0A : LVColor.Alpha2W_White_002
		borderWidth: 1
		borderColor: LVColor.Alpha10W_White_01
		borderStyle: Qt.DashLine
		dashPattern: [1, 2]
	}

	Item {
		id: content
		width: parent.width
		height: aiWriteImage.height + aiWriteImage.anchors.topMargin
				+ aiWriteTitle.height + aiWriteTitle.anchors.topMargin
				+ aiWriteDesc.height + aiWriteDesc.anchors.topMargin
				+ aiWriteStartBtn.height + aiWriteStartBtn.anchors.topMargin + 26 // aiWriteStartBtn.anchors.bottomMargin
		Image {
			id: aiWriteImage
			anchors {
				top: parent.top
				topMargin: 26
				horizontalCenter: parent.horizontalCenter
			}
			width: 22
			height: 23
			source: "qrc:/MaterialPanel/resource/Text/ai_write_add.svg"
			sourceSize: Qt.size(22 * 2, 23 * 2)
		}

		Text {
			id: aiWriteTitle
			anchors {
				top: aiWriteImage.bottom
				topMargin: 4
				horizontalCenter: parent.horizontalCenter
			}
			font:  LVFont.Body13
			text: i18n.tr("pc_ai_writer_capition")
			color: LVColor.Text_Primary
		}

		Text {
			id: aiWriteDesc
			anchors {
				top: aiWriteTitle.bottom
				topMargin: 4
				left: parent.left
				leftMargin: 20
				right: parent.right
				rightMargin: 20
			}
			font: LVFont.OverlineRegular10
			horizontalAlignment: Text.AlignHCenter
			text: i18n.tr("pc_ai_writer_intro")
			 color: LVColor.Grey1
			wrapMode: Text.Wrap
		}

		VETextButton {
			id: aiWriteStartBtn
			anchors {
				top: aiWriteDesc.bottom
				topMargin: 10
				horizontalCenter: parent.horizontalCenter
			}
			height: 22
			width: 72
			title: i18n.tr("pc_ai_writer_start_to_use")
			type: VECType.VETextButton_primary
		}

        VipIcon {
            anchors {
                right: aiWriteStartBtn.right
                verticalCenter: aiWriteStartBtn.top
            }
            isVip: !(viewModel?.isLimitFree ?? false)
            isLimitFree: viewModel?.isLimitFree ?? false
        }
	}

	MouseArea {
		id: mouseArea
		anchors.fill: parent
		hoverEnabled: true
		onClicked: {
			root.startBtnClicked()
		}
	}
}
