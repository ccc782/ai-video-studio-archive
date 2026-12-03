dimport GeneralBiz
import VECreator

import GeneralBizUI

OnlineResourceInfoView {
    id:root

    width: 62
    height: width
    isOpenContentBG: true
    favBtnRightMarginNeedSpecial: true
    contentBGColor: "#242424"

    onBaseViewModelChanged: {
        if (baseViewModel) {
            baseViewModel.qmlInit()
        }
    }
}
