>import GeneralBiz
import FunctionPanel
import VECreator

import GeneralBizUI

OnlineResourceInfoView {
    id:root
    property BackgroundBrandItemInfoViewModel viewModel: null
    baseViewModel: viewModel
    width: 62
    height: width
    opacity: viewModel?.disableBrandMaterialUse(true) ? 0.3 : 1
}
